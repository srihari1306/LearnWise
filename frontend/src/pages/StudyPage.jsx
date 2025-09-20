import React, { useState, useEffect, useRef } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import axios from 'axios';

export default function StudyPage() {
  const { pdfId } = useParams();
  const [pdfDetails, setPdfDetails] = useState(null);
  const [messages, setMessages] = useState([]);
  const [userInput, setUserInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const chatEndRef = useRef(null);
  const [summary, setSummary] = useState('');
  const [isSummarizing, setIsSummarizing] = useState(false);
  const [showSummaryModal, setShowSummaryModal] = useState(false);
  const [isGeneratingQuiz, setIsGeneratingQuiz] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    // Fetch PDF details when the component loads
    const fetchPdfDetails = async () => {
      try {
        const response = await axios.get(`/api/files/${pdfId}`);
        setPdfDetails(response.data);
        setMessages([{
          sender: 'ai',
          text: `Hello! I'm ready to answer questions about "${response.data.filename}". What would you like to know?`
        }]);
      } catch (error) {
        console.error("Failed to fetch PDF details:", error);
      }
    };
    fetchPdfDetails();
  }, [pdfId]);

  useEffect(() => {
    // Auto-scroll to the bottom of the chat
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!userInput.trim()) return;

    const userMessage = { sender: 'user', text: userInput };
    setMessages(prev => [...prev, userMessage]);
    setUserInput('');
    setIsLoading(true);

    try {
      const response = await axios.post('/api/chat', {
        pdf_file_id: pdfId,
        query: userInput
      });
      const aiMessage = { sender: 'ai', text: response.data.answer };
      setMessages(prev => [...prev, aiMessage]);
    } catch (error) {
      console.error("Error sending message:", error);
      const errorMessage = { sender: 'ai', text: "Sorry, I encountered an error. Please try again." };
      setMessages(prev => [...prev, errorMessage]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleGenerateSummary = async () => {
    setIsSummarizing(true);
    try {
      const response = await axios.post('/api/summarize', { pdf_file_id: pdfId });
      setSummary(response.data.summary);
      setShowSummaryModal(true); // Open the modal
    } catch (error) {
      console.error("Failed to generate summary:", error);
      alert("Could not generate a summary for this document.");
    } finally {
      setIsSummarizing(false);
    }
  };

    const handleGenerateQuiz = async () => {
        setIsGeneratingQuiz(true);
        try {
            const response = await axios.post('/api/generate_quiz', { pdf_file_id: pdfId });
            navigate(`/quiz/${response.data.quiz_id}`); // Navigate to the quiz page
        } catch (error) {
            console.error("Failed to generate quiz:", error);
            alert("Could not generate a quiz for this document.");
        } finally {
            setIsGeneratingQuiz(false);
        }
    };

  return (
    <div className="min-h-screen bg-gray-900 text-white flex flex-col">
      <header className="bg-gray-800 p-4 shadow-md flex items-center justify-between">
        <Link to={`/workspace/${pdfDetails?.workspace_id}`} className="text-blue-400 hover:underline">
          &larr; Back to Workspace
        </Link>
        <h1 className="text-xl font-bold text-center">{pdfDetails?.filename}</h1>
        <div className="flex gap-4">
            <button
                onClick={handleGenerateSummary}
                disabled={isSummarizing}
                className="bg-purple-600 hover:bg-purple-700 disabled:bg-gray-500 text-white font-bold py-2 px-4 rounded-md"
            >
                {isSummarizing ? 'Summarizing...' : 'Summarize'}
            </button>

            <button
                onClick={handleGenerateQuiz}
                disabled={isGeneratingQuiz}
                className="bg-green-600 hover:bg-green-700 disabled:bg-gray-500 text-white font-bold py-2 px-4 rounded-md"
            >
                {isGeneratingQuiz ? 'Generating...' : 'Generate Quiz'}
            </button>
        </div>
      </header>
      
      <main className="flex-grow p-4 overflow-y-auto">
        <div className="max-w-3xl mx-auto space-y-4">
          {messages.map((msg, index) => (
            <div key={index} className={`flex ${msg.sender === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-lg p-3 rounded-lg ${msg.sender === 'user' ? 'bg-blue-600' : 'bg-gray-700'}`}>
                <p style={{ whiteSpace: 'pre-wrap' }}>{msg.text}</p>
              </div>
            </div>
          ))}
          {isLoading && (
            <div className="flex justify-start">
              <div className="max-w-lg p-3 rounded-lg bg-gray-700">
                <p>Thinking...</p>
              </div>
            </div>
          )}
          <div ref={chatEndRef} />
        </div>
      </main>

      <footer className="p-4 bg-gray-900 sticky bottom-0">
        <form onSubmit={handleSendMessage} className="max-w-3xl mx-auto flex gap-4">
          <input
            type="text"
            value={userInput}
            onChange={(e) => setUserInput(e.target.value)}
            placeholder="Ask a question about the document..."
            className="flex-grow px-4 py-2 bg-gray-700 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            disabled={isLoading}
          />
          <button type="submit" disabled={isLoading} className="bg-blue-600 hover:bg-blue-700 disabled:bg-gray-500 text-white font-bold py-2 px-4 rounded-md">
            Send
          </button>
        </form>
      </footer>

      {showSummaryModal && (
        <div className="fixed inset-0 bg-black bg-opacity-75 flex items-center justify-center p-4 z-50">
          <div className="bg-gray-800 rounded-lg shadow-xl max-w-2xl w-full max-h-[80vh] flex flex-col">
            <div className="p-4 border-b border-gray-700 flex justify-between items-center">
              <h2 className="text-2xl font-bold">Document Summary</h2>
              <button onClick={() => setShowSummaryModal(false)} className="text-gray-400 hover:text-white text-2xl">&times;</button>
            </div>
            <div className="p-6 overflow-y-auto">
              <p style={{ whiteSpace: 'pre-wrap' }}>{summary}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}