import os
from flask import Flask, jsonify, request, session, g
from sqlalchemy.orm import joinedload
from dotenv import load_dotenv
from flask_bcrypt import Bcrypt
from functools import wraps
from werkzeug.utils import secure_filename
import PyPDF2
import numpy as np
import faiss
import google.generativeai as genai
from datetime import datetime, timedelta
import json

# Import all models
from models import db, User, Workspace, PDFFile, TextChunk, Quiz, Question, AnswerOption, UserQuestionPerformance

load_dotenv()

# --- Gemini API Configuration ---
genai.configure(api_key=os.getenv("GEMINI_API_KEY"))

# --- App Configuration ---
app = Flask(__name__)
app.config['SECRET_KEY'] = os.getenv('SECRET_KEY', 'your_fallback_secret_key')
app.config['SQLALCHEMY_DATABASE_URI'] = 'sqlite:///learnwise.db'
app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False
app.config['UPLOAD_FOLDER'] = 'uploads'
ALLOWED_EXTENSIONS = {'pdf'}

# --- Initialize Extensions ---
db.init_app(app)
bcrypt = Bcrypt(app)

# --- Helper Functions ---

def allowed_file(filename):
    return '.' in filename and filename.rsplit('.', 1)[1].lower() in ALLOWED_EXTENSIONS

def chunk_text(text, chunk_size=1000, chunk_overlap=200):
    chunks = []
    start = 0
    while start < len(text):
        end = start + chunk_size
        chunks.append(text[start:end])
        start += chunk_size - chunk_overlap
    return chunks

def process_and_embed(text_content, pdf_file_record):
    """Chunks text, creates embeddings, builds a FAISS index, and saves everything."""
    print("Step 1: Chunking text...")
    text_chunks = chunk_text(text_content)

    print(f"Step 2: Generating embeddings for {len(text_chunks)} chunks...")
    # Use the 'text-embedding-004' model
    result = genai.embed_content(
        model="models/text-embedding-004",
        content=text_chunks,
        task_type="RETRIEVAL_DOCUMENT"
    )
    embeddings = result['embedding']

    # Convert to numpy array
    embeddings_np = np.array(embeddings).astype('float32')

    # FAISS index setup (Gemini 'text-embedding-004' has 768 dimensions)
    embedding_dimension = embeddings_np.shape[1]
    index = faiss.IndexFlatL2(embedding_dimension)
    index.add(embeddings_np)

    print("Step 3: Saving FAISS index and text chunks to DB...")
    # Save FAISS index to disk
    faiss_index_path = os.path.join(app.config['UPLOAD_FOLDER'], f"index_{pdf_file_record.id}.faiss")
    faiss.write_index(index, faiss_index_path)

    # Update the PDFFile record with the path
    pdf_file_record.faiss_index_path = faiss_index_path

    # Save text chunks to the database
    for i, chunk_content in enumerate(text_chunks):
        new_chunk = TextChunk(
            content=chunk_content,
            pdf_file_id=pdf_file_record.id,
            faiss_index=i
        )
        db.session.add(new_chunk)

    db.session.commit()
    print("--- Processing Complete ---")
# Decorator to protect routes that require a login
def login_required(f):
    @wraps(f)
    def decorated_function(*args, **kwargs):
        user_id = session.get('user_id')
        if user_id is None:
            return jsonify({"error": "Unauthorized, please log in"}), 401

        # Use Flask's 'g' object to store the current user
        g.user = User.query.get(user_id)
        if g.user is None:
             return jsonify({"error": "User not found"}), 404

        return f(*args, **kwargs)
    return decorated_function


# --- API Routes ---

@app.route('/api/test')
def test_route():
    return jsonify({"message": "Success! The backend server is running."})

# User Registration
@app.route('/api/register', methods=['POST'])
def register():
    data = request.get_json()
    username = data.get('username')
    password = data.get('password')

    if not username or not password:
        return jsonify({"error": "Username and password are required"}), 400

    if User.query.filter_by(username=username).first():
        return jsonify({"error": "Username already exists"}), 409

    hashed_password = bcrypt.generate_password_hash(password).decode('utf-8')
    new_user = User(username=username, password_hash=hashed_password)
    db.session.add(new_user)
    db.session.commit()

    return jsonify({"message": f"User {username} created successfully"}), 201

# User Login
@app.route('/api/login', methods=['POST'])
def login():
    data = request.get_json()
    username = data.get('username')
    password = data.get('password')

    user = User.query.filter_by(username=username).first()

    if user and bcrypt.check_password_hash(user.password_hash, password):
        session['user_id'] = user.id
        return jsonify({"id": user.id, "username": user.username}), 200

    return jsonify({"error": "Invalid username or password"}), 401

# Check Session
@app.route('/api/check_session')
def check_session():
    user_id = session.get('user_id')
    if not user_id:
        return jsonify({"error": "Unauthorized"}), 401

    user = User.query.get(user_id)
    if not user:
         return jsonify({"error": "User not found"}), 404

    return jsonify({"id": user.id, "username": user.username}), 200

# User Logout
@app.route('/api/logout', methods=['POST'])
def logout():
    session.pop('user_id', None)
    return jsonify({"message": "Logout successful"}), 200

# --- Workspace Routes ---

# Get all workspaces for the logged-in user
@app.route('/api/workspaces', methods=['GET'])
@login_required # Protect this route
def get_workspaces():
    # g.user is available thanks to the @login_required decorator
    workspaces = Workspace.query.filter_by(user_id=g.user.id).all()
    workspaces_data = [{"id": ws.id, "name": ws.name} for ws in workspaces]
    return jsonify(workspaces_data), 200

# Get a single workspace with its files
@app.route('/api/workspaces/<int:workspace_id>', methods=['GET'])
@login_required
def get_workspace(workspace_id):
    workspace = Workspace.query.filter_by(id=workspace_id, user_id=g.user.id).first()

    if not workspace:
        return jsonify({"error": "Workspace not found or you don't have access"}), 404

    files_data = [{"id": f.id, "filename": f.filename} for f in workspace.files]
    
    return jsonify({
        "id": workspace.id,
        "name": workspace.name,
        "files": files_data
    }), 200

# Create a new workspace
@app.route('/api/workspaces', methods=['POST'])
@login_required # Protect this route
def create_workspace():
    data = request.get_json()
    name = data.get('name')

    if not name:
        return jsonify({"error": "Workspace name is required"}), 400

    new_workspace = Workspace(name=name, user_id=g.user.id)
    db.session.add(new_workspace)
    db.session.commit()

    return jsonify({"id": new_workspace.id, "name": new_workspace.name}), 201

# Delete a workspace
@app.route('/api/workspaces/<int:workspace_id>', methods=['DELETE'])
@login_required # Protect this route
def delete_workspace(workspace_id):
    workspace = Workspace.query.get(workspace_id)

    if not workspace:
        return jsonify({"error": "Workspace not found"}), 404

    # IMPORTANT: Ensure the user owns this workspace
    if workspace.user_id != g.user.id:
        return jsonify({"error": "Forbidden: You do not own this workspace"}), 403

    db.session.delete(workspace)
    db.session.commit()

    return jsonify({"message": f"Workspace '{workspace.name}' deleted successfully"}), 200


# --- PDF Processing Route (Updated) ---

@app.route('/api/upload_pdf', methods=['POST'])
@login_required
def upload_pdf():
    if 'file' not in request.files:
        return jsonify({"error": "No file part in the request"}), 400
    file = request.files['file']
    workspace_id = request.form.get('workspace_id')
    if not workspace_id:
        return jsonify({"error": "No workspace ID provided"}), 400
    if file.filename == '' or not allowed_file(file.filename):
        return jsonify({"error": "Invalid file or file type not allowed"}), 400

    workspace = Workspace.query.filter_by(id=workspace_id, user_id=g.user.id).first()
    if not workspace:
        return jsonify({"error": "Workspace not found or you don't have access"}), 404

    filename = secure_filename(file.filename)
    filepath = os.path.join(app.config['UPLOAD_FOLDER'], filename)
    file.save(filepath)

    # Create the initial file record to get an ID
    new_file = PDFFile(filename=filename, workspace_id=workspace.id)
    db.session.add(new_file)
    db.session.commit()

    try:
        with open(filepath, 'rb') as f:
            reader = PyPDF2.PdfReader(f)
            text_content = ""
            for page in reader.pages:
                text_content += page.extract_text() or ""

        # --- NEW: Call the processing function ---
        process_and_embed(text_content, new_file)

    except Exception as e:
        db.session.delete(new_file)
        db.session.commit()
        if os.path.exists(filepath):
            os.remove(filepath)
        return jsonify({"error": f"Failed to process PDF: {str(e)}"}), 500

    return jsonify({
        "message": "File uploaded and processed successfully",
        "file_id": new_file.id,
        "filename": new_file.filename
    }), 201
    
# Get a single PDF file's details
@app.route('/api/files/<int:pdf_id>', methods=['GET'])
@login_required
def get_file_details(pdf_id):
    # Join with Workspace to ensure the file belongs to the current user
    pdf_file = db.session.query(PDFFile).join(Workspace).filter(
        PDFFile.id == pdf_id,
        Workspace.user_id == g.user.id
    ).first()

    if not pdf_file:
        return jsonify({"error": "File not found or you don't have access"}), 404

    return jsonify({
        "id": pdf_file.id,
        "filename": pdf_file.filename,
        "workspace_id": pdf_file.workspace_id
    }), 200


# Summarization Route
@app.route('/api/summarize', methods=['POST'])
@login_required
def summarize_pdf():
    data = request.get_json()
    pdf_id = data.get('pdf_file_id')

    if not pdf_id:
        return jsonify({"error": "PDF File ID is required"}), 400

    # Verify user owns the PDF file
    pdf_file = db.session.query(PDFFile).join(Workspace).filter(
        PDFFile.id == pdf_id,
        Workspace.user_id == g.user.id
    ).first()

    if not pdf_file:
        return jsonify({"error": "File not found or you don't have access"}), 404

    # Retrieve all text chunks for the document
    chunks = TextChunk.query.filter_by(pdf_file_id=pdf_id).order_by(TextChunk.faiss_index).all()
    if not chunks:
        return jsonify({"error": "No content found for this document to summarize."}), 404

    full_text = "".join([chunk.content for chunk in chunks])

    try:
        # Construct the prompt for the generative model
        prompt = f"""
        Please provide a concise, easy-to-read summary of the following document.
        Focus on the main ideas and key takeaways.

        **Document Content:**
        {full_text}
        """

        model = genai.GenerativeModel('gemini-1.5-flash-latest')
        response = model.generate_content(prompt)

        return jsonify({"summary": response.text})

    except Exception as e:
        print(f"Error during summarization: {e}")
        return jsonify({"error": "An error occurred while generating the summary."}), 500


# --- Chat / RAG Route ---

@app.route('/api/chat', methods=['POST'])
@login_required
def chat_with_pdf():
    data = request.get_json()
    pdf_file_id = data.get('pdf_file_id')
    query = data.get('query')

    if not pdf_file_id or not query:
        return jsonify({"error": "PDF File ID and query are required"}), 400

    # 1. Verify user owns the PDF file
    pdf_file = PDFFile.query.join(Workspace).filter(
        PDFFile.id == pdf_file_id,
        Workspace.user_id == g.user.id
    ).first()

    if not pdf_file or not pdf_file.faiss_index_path:
        return jsonify({"error": "File not found, not processed, or you don't have access"}), 404

    try:
        # 2. Load the FAISS index from disk
        index = faiss.read_index(pdf_file.faiss_index_path)

        # 3. Embed the user's query
        query_embedding_result = genai.embed_content(
            model="models/text-embedding-004",
            content=query,
            task_type="RETRIEVAL_QUERY"
        )
        query_embedding = np.array(query_embedding_result['embedding']).astype('float32').reshape(1, -1)

        # 4. Perform semantic search in FAISS
        k = 3 # Number of relevant chunks to retrieve
        distances, indices = index.search(query_embedding, k)

        # 5. Retrieve the actual text chunks from the database
        retrieved_chunks = TextChunk.query.filter(
            TextChunk.pdf_file_id == pdf_file_id,
            TextChunk.faiss_index.in_([int(i) for i in indices[0]])
        ).all()

        context = "\n\n".join([chunk.content for chunk in retrieved_chunks])

        # 6. Construct the prompt for the generative model
        prompt = f"""
        Based *only* on the context provided below, answer the user's question. 
        If the context doesn't contain the answer, state that you cannot answer based on the available information.

        **Context:**
        {context}

        **Question:**
        {query}
        """

        # 7. Generate the answer using Gemini
        model = genai.GenerativeModel('gemini-1.5-flash-latest')
        response = model.generate_content(prompt)

        return jsonify({"answer": response.text})

    except Exception as e:
        print(f"Error during chat processing: {e}")
        return jsonify({"error": "An error occurred while processing your request."}), 500

# Quiz Generation Route
@app.route('/api/generate_quiz', methods=['POST'])
@login_required
def generate_quiz():
    data = request.get_json()
    pdf_id = data.get('pdf_file_id')

    pdf_file = db.session.query(PDFFile).join(Workspace).filter(
        PDFFile.id == pdf_id,
        Workspace.user_id == g.user.id
    ).first()

    if not pdf_file:
        return jsonify({"error": "File not found or you don't have access"}), 404
    
    # Optional: Prevent re-generating a quiz if one already exists
    if pdf_file.quiz:
        return jsonify({"quiz_id": pdf_file.quiz.id})

    full_text = "".join([chunk.content for chunk in pdf_file.chunks])

    try:
        prompt = f"""
        Based on the following document text, generate a 5-question multiple-choice quiz.
        The questions should cover the main topics of the document.
        Return the quiz as a single JSON object. Do not include any text or formatting outside of the JSON object.
        The JSON object should have a single key "questions", which is an array of objects.
        Each object in the array should have:
        1. A "question_text" key with the question string.
        2. An "options" key with an array of 4 strings.
        3. A "correct_answer" key with the string of the correct option.

        Example format:
        {{
          "questions": [
            {{
              "question_text": "What is the capital of France?",
              "options": ["London", "Berlin", "Paris", "Madrid"],
              "correct_answer": "Paris"
            }}
          ]
        }}

        Document Text:
        ---
        {full_text[:8000]}
        ---
        """

        model = genai.GenerativeModel('gemini-1.5-flash-latest')
        response = model.generate_content(prompt)
        
        # Clean the response and parse the JSON
        response_text = response.text.strip().replace('```json', '').replace('```', '')
        quiz_data = json.loads(response_text)

        # Create and save the quiz to the database
        new_quiz = Quiz(pdf_file_id=pdf_id)
        db.session.add(new_quiz)
        db.session.flush() # Use flush to get the new_quiz.id before committing

        for q_data in quiz_data['questions']:
            new_question = Question(quiz_id=new_quiz.id, question_text=q_data['question_text'])
            db.session.add(new_question)
            db.session.flush() # Get new_question.id

            for option_text in q_data['options']:
                is_correct = (option_text == q_data['correct_answer'])
                new_option = AnswerOption(question_id=new_question.id, option_text=option_text, is_correct=is_correct)
                db.session.add(new_option)
        
        db.session.commit()
        return jsonify({"quiz_id": new_quiz.id}), 201

    except Exception as e:
        db.session.rollback()
        print(f"Error generating quiz: {e}")
        return jsonify({"error": "Failed to generate or parse quiz from AI."}), 500


# Fetch a specific quiz
@app.route('/api/quiz/<int:quiz_id>', methods=['GET'])
@login_required
def get_quiz(quiz_id):
    quiz = db.session.query(Quiz).join(PDFFile).join(Workspace).filter(
        Quiz.id == quiz_id,
        Workspace.user_id == g.user.id
    ).first()

    if not quiz:
        return jsonify({"error": "Quiz not found or you don't have access"}), 404

    questions_data = []
    for q in quiz.questions:
        options_data = [{"id": opt.id, "text": opt.option_text} for opt in q.options]
        questions_data.append({
            "id": q.id,
            "text": q.question_text,
            "options": options_data,
            "correct_option_id": next((opt.id for opt in q.options if opt.is_correct), None)
        })
    
    return jsonify({"id": quiz.id, "pdf_file_id": quiz.pdf_file_id, "questions": questions_data})


# --- SM-2 Algorithm Logic ---
def update_sm2(performance, easiness_factor, interval, repetitions):
    """
    Updates SM-2 parameters based on user performance.
    `performance` is a quality score from 0-5.
    """
    if performance < 3:
        # Incorrect response, reset repetitions and interval
        repetitions = 0
        interval = 1
    else:
        # Correct response
        repetitions += 1
        if repetitions == 1:
            interval = 1
        elif repetitions == 2:
            interval = 6
        else:
            interval = round(interval * easiness_factor)
    
    # Update easiness factor
    easiness_factor += (0.1 - (5 - performance) * (0.08 + (5 - performance) * 0.02))
    if easiness_factor < 1.3:
        easiness_factor = 1.3

    # Calculate next review date
    next_review_date = datetime.utcnow() + timedelta(days=interval)
    
    return easiness_factor, interval, repetitions, next_review_date

# --- New Route to Handle Quiz Submissions ---
@app.route('/api/submit_quiz', methods=['POST'])
@login_required
def submit_quiz():
    data = request.get_json()
    quiz_id = data.get('quiz_id')
    answers = data.get('answers') # Expected format: { 'question_id': 'selected_option_id' }

    quiz = db.session.query(Quiz).filter_by(id=quiz_id).first()
    # A daily quiz will not have a quiz_id in the DB, so we find questions from the payload
    if not quiz and quiz_id == 'daily':
        question_ids = [int(q_id) for q_id in answers.keys()]
        questions = db.session.query(Question).filter(Question.id.in_(question_ids)).all()
    elif quiz:
        questions = quiz.questions
    else:
        return jsonify({"error": "Quiz not found"}), 404

    score = 0
    results = []

    for q in questions:
        correct_option = next((opt for opt in q.options if opt.is_correct), None)
        user_option_id = int(answers.get(str(q.id)))

        is_correct = (user_option_id == correct_option.id)
        if is_correct:
            score += 1
        
        results.append({"question_id": q.id, "is_correct": is_correct})
        
        performance_quality = 5 if is_correct else 1

        # --- FIX IS HERE ---
        # Get the performance record for this user and question
        performance_record = UserQuestionPerformance.query.filter_by(
            user_id=g.user.id,
            question_id=q.id
        ).first()

        if performance_record:
            # If the record exists, use its current SM-2 values
            ef, i, r = performance_record.easiness_factor, performance_record.interval, performance_record.repetitions
        else:
            # If it's a new record, create it and use the default starting values
            performance_record = UserQuestionPerformance(user_id=g.user.id, question_id=q.id)
            db.session.add(performance_record)
            ef, i, r = 2.5, 0, 0 # Default starting values

        # Update the record using the SM-2 algorithm
        (
            performance_record.easiness_factor,
            performance_record.interval,
            performance_record.repetitions,
            performance_record.next_review_date,
        ) = update_sm2(performance_quality, ef, i, r)
        # --- END OF FIX ---

    db.session.commit()
    
    final_score = (score / len(questions)) * 100
    return jsonify({"score": final_score, "results": results})

# Progress Tracking Route
@app.route('/api/progress', methods=['GET'])
@login_required
def get_progress():
    today = datetime.utcnow().date()
    
    # Count total items the user has started learning
    items_learned = UserQuestionPerformance.query.filter_by(user_id=g.user.id).count()

    # Count items scheduled for review today or earlier
    items_due_for_review = UserQuestionPerformance.query.filter(
        UserQuestionPerformance.user_id == g.user.id,
        UserQuestionPerformance.next_review_date <= datetime.combine(today, datetime.max.time())
    ).count()

    return jsonify({
        "items_learned": items_learned,
        "items_due_for_review": items_due_for_review
    })

# Daily Review Quiz Route
@app.route('/api/daily_quiz', methods=['GET'])
@login_required
def get_daily_quiz():
    today = datetime.utcnow().date()

    # Find all questions due for review for the current user
    # --- The query is updated here to be more efficient ---
    due_performance_records = UserQuestionPerformance.query.options(
        joinedload(UserQuestionPerformance.question)
    ).filter(
        UserQuestionPerformance.user_id == g.user.id,
        UserQuestionPerformance.next_review_date <= datetime.combine(today, datetime.max.time())
    ).all()

    if not due_performance_records:
        return jsonify({"questions": []})

    questions_data = []
    for record in due_performance_records:
        # Now `record.question` will work correctly
        q = record.question 
        options_data = [{"id": opt.id, "text": opt.option_text} for opt in q.options]
        questions_data.append({
            "id": q.id,
            "text": q.question_text,
            "options": options_data,
            "correct_option_id": next((opt.id for opt in q.options if opt.is_correct), None)
        })

    return jsonify({"id": "daily", "questions": questions_data})


# Study Plan Generation Route (Enhanced)
@app.route('/api/generate_study_plan', methods=['POST'])
@login_required
def generate_study_plan():
    data = request.get_json()
    pdf_id = data.get('pdf_file_id')
    deadline_str = data.get('deadline') # New: get the deadline string

    if not pdf_id or not deadline_str:
        return jsonify({"error": "PDF File ID and deadline are required"}), 400

    pdf_file = db.session.query(PDFFile).join(Workspace).filter(
        PDFFile.id == pdf_id,
        Workspace.user_id == g.user.id
    ).first()

    if not pdf_file:
        return jsonify({"error": "File not found or you don't have access"}), 404

    full_text = "".join([chunk.content for chunk in pdf_file.chunks])
    
    # New: Add date context to the prompt
    start_date = datetime.utcnow().strftime('%Y-%m-%d')
    
    try:
        # New, more powerful prompt
        prompt = f"""
        Act as an expert academic advisor creating a study schedule for a student.
        The student's course is described in the syllabus text below.
        The student needs to be prepared by a specific deadline.

        Start Date: {start_date}
        Final Deadline: {deadline_str}

        Your task is to create a realistic, week-by-week study plan that fits within this timeframe.
        - Analyze the topics and chapters from the syllabus.
        - Distribute the workload evenly across the weeks. If the timeline is short, make the plan more intensive. If it's long, space things out appropriately.
        - Structure the output as a single JSON object with a key "study_plan", which is an array of weekly objects.
        - Each weekly object must have "week", "topic", and an array of "tasks".

        Syllabus Text:
        ---
        {full_text[:8000]}
        ---
        """

        model = genai.GenerativeModel('gemini-1.5-flash-latest')
        response = model.generate_content(prompt)

        response_text = response.text.strip().replace('```json', '').replace('```', '')
        plan_data = json.loads(response_text)

        return jsonify(plan_data), 200

    except Exception as e:
        print(f"Error generating study plan: {e}")
        return jsonify({"error": "Failed to generate a study plan from the document."}), 500

# --- Main Entry Point ---
if __name__ == '__main__':
    app.run(host='0.0.0.0', port=5001, debug=True)