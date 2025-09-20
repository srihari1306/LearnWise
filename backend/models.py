from flask_sqlalchemy import SQLAlchemy
from sqlalchemy.orm import relationship
from datetime import datetime, timedelta

db = SQLAlchemy()

class User(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    username = db.Column(db.String(80), unique=True, nullable=False)
    password_hash = db.Column(db.String(128), nullable=False)

    workspaces = relationship('Workspace', back_populates='user', cascade='all, delete-orphan')

    def __repr__(self):
        return f'<User {self.username}>'

class Workspace(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(100), nullable=False)
    user_id = db.Column(db.Integer, db.ForeignKey('user.id'), nullable=False)

    user = relationship('User', back_populates='workspaces')
    files = relationship('PDFFile', back_populates='workspace', cascade='all, delete-orphan')

class PDFFile(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    filename = db.Column(db.String(255), nullable=False)
    upload_date = db.Column(db.DateTime, server_default=db.func.now())
    workspace_id = db.Column(db.Integer, db.ForeignKey('workspace.id'), nullable=False)
    faiss_index_path = db.Column(db.String(255), nullable=True)

    workspace = relationship('Workspace', back_populates='files')
    chunks = relationship('TextChunk', back_populates='pdf_file', cascade='all, delete-orphan')
    quiz = relationship('Quiz', back_populates='pdf_file', uselist=False, cascade='all, delete-orphan')
    
class TextChunk(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    content = db.Column(db.Text, nullable=False)
    pdf_file_id = db.Column(db.Integer, db.ForeignKey('pdf_file.id'), nullable=False)
    # This will correspond to the row number in the FAISS index
    faiss_index = db.Column(db.Integer, nullable=False)

    pdf_file = relationship('PDFFile', back_populates='chunks')
    
    
class Quiz(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    pdf_file_id = db.Column(db.Integer, db.ForeignKey('pdf_file.id'), nullable=False, unique=True)
    
    pdf_file = relationship('PDFFile', back_populates='quiz')
    questions = relationship('Question', back_populates='quiz', cascade='all, delete-orphan')

class Question(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    quiz_id = db.Column(db.Integer, db.ForeignKey('quiz.id'), nullable=False)
    question_text = db.Column(db.Text, nullable=False)
    
    quiz = relationship('Quiz', back_populates='questions')
    options = relationship('AnswerOption', back_populates='question', cascade='all, delete-orphan')
    performances = relationship('UserQuestionPerformance', back_populates='question', cascade='all, delete-orphan')

class AnswerOption(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    question_id = db.Column(db.Integer, db.ForeignKey('question.id'), nullable=False)
    option_text = db.Column(db.Text, nullable=False)
    is_correct = db.Column(db.Boolean, nullable=False, default=False)

    question = relationship('Question', back_populates='options')
    

class UserQuestionPerformance(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey('user.id'), nullable=False)
    question_id = db.Column(db.Integer, db.ForeignKey('question.id'), nullable=False)

    question = relationship('Question', back_populates='performances')
    
    # SM-2 Algorithm Fields
    easiness_factor = db.Column(db.Float, nullable=False, default=2.5)
    interval = db.Column(db.Integer, nullable=False, default=0)
    repetitions = db.Column(db.Integer, nullable=False, default=0)
    next_review_date = db.Column(db.DateTime, nullable=False, default=datetime.utcnow)

    # Add unique constraint to ensure one record per user-question pair
    __table_args__ = (db.UniqueConstraint('user_id', 'question_id', name='_user_question_uc'),)