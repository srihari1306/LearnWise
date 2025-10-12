import React, { useState, useEffect, useRef } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import axios from 'axios';
import WorkspaceAnalytics from '../components/WorkspaceAnalytics'; // Make sure this component exists

export default function WorkspacePage() {
    const { workspaceId } = useParams();
    const navigate = useNavigate();
    const [workspace, setWorkspace] = useState(null);
    const [files, setFiles] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const [activeTab, setActiveTab] = useState('chat');
    
    // Chat state
    const [messages, setMessages] = useState([]);
    const [userInput, setUserInput] = useState('');
    const [isAiLoading, setIsAiLoading] = useState(false);
    const chatEndRef = useRef(null);

    // File Upload state
    const [selectedFile, setSelectedFile] = useState(null);
    const [isUploading, setIsUploading] = useState(false);

    // Summary & Quiz state
    const [showSummaryModal, setShowSummaryModal] = useState(false);
    const [summary, setSummary] = useState('');
    const [isSummarizing, setIsSummarizing] = useState(false);
    const [isGeneratingQuiz, setIsGeneratingQuiz] = useState(null);

    useEffect(() => {
        const fetchWorkspaceData = async () => {
            try {
                const response = await axios.get(`/api/workspaces/${workspaceId}`);
                setWorkspace(response.data);
                setFiles(response.data.files);
                if (activeTab === 'chat') {
                    setMessages([{ sender: 'ai', text: `Hello! I'm ready to answer questions about all the documents in the "${response.data.name}" workspace.` }]);
                }
            } catch (error) {
                console.error("Failed to fetch workspace data:", error);
            } finally {
                setIsLoading(false);
            }
        };
        fetchWorkspaceData();
    }, [workspaceId]);

    useEffect(() => {
        if (activeTab === 'chat') {
            chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
        }
    }, [messages, activeTab]);

    const handleSendMessage = async (e) => {
        e.preventDefault();
        if (!userInput.trim()) return;
        const userMessage = { sender: 'user', text: userInput };
        setMessages(prev => [...prev, userMessage]);
        setUserInput('');
        setIsAiLoading(true);
        try {
            const response = await axios.post('/api/chat', { workspace_id: workspaceId, query: userInput });
            const aiMessage = { sender: 'ai', text: response.data.answer };
            setMessages(prev => [...prev, aiMessage]);
        } catch (error) {
            console.error("Error sending message:", error);
            const errorMessage = { sender: 'ai', text: "Sorry, I encountered an error. Please try again." };
            setMessages(prev => [...prev, errorMessage]);
        } finally {
            setIsAiLoading(false);
        }
    };
    
    const handleFileChange = (e) => setSelectedFile(e.target.files[0]);

    const handleFileUpload = async (e) => {
        e.preventDefault();
        if (!selectedFile) { alert("Please select a file."); return; }
        setIsUploading(true);
        const formData = new FormData();
        formData.append('file', selectedFile);
        formData.append('workspace_id', workspaceId);
        try {
            const response = await axios.post('/api/upload_pdf', formData, { headers: { 'Content-Type': 'multipart/form-data' } });
            setFiles([...files, response.data]);
            setSelectedFile(null);
            document.getElementById('file-input').value = null;
            alert("File uploaded successfully! It is now part of my knowledge base.");
        } catch (error) {
            console.error("File upload failed:", error);
            alert("File upload failed.");
        } finally {
            setIsUploading(false);
        }
    };

    const handleSummarizeWorkspace = async () => {
        setIsSummarizing(true);
        try {
            const response = await axios.post('/api/workspace/summarize', { workspace_id: workspaceId });
            setSummary(response.data.summary);
            setShowSummaryModal(true);
        } catch (error) {
            console.error("Failed to generate summary:", error);
            alert("Could not generate a summary for this workspace.");
        } finally {
            setIsSummarizing(false);
        }
    };

    const handleGenerateQuiz = async (pdfId) => {
        setIsGeneratingQuiz(pdfId);
        try {
            const response = await axios.post('/api/generate_quiz', { pdf_file_id: pdfId });
            navigate(`/quiz/${response.data.quiz_id}`, { state: { workspaceId: workspaceId } });
        } catch (error) {
            console.error("Failed to generate quiz:", error);
            alert("Could not generate a quiz for this document.");
        } finally {
            setIsGeneratingQuiz(null);
        }
    };
    
    const handleStartDailyQuiz = async () => {
        try {
            const response = await axios.get(`/api/workspace/${workspaceId}/daily_quiz`);
            if (response.data.questions.length === 0) {
                alert("You have no items to review in this workspace today!");
                return;
            }
            navigate(`/quiz/${response.data.quiz_id}`, { state: { workspaceId: workspaceId } });
        } catch (error) {
            console.error('Failed to start daily quiz:', error);
            alert('Could not start the daily quiz session.');
        }
    };

    if (isLoading) return <div className="min-h-screen bg-gray-900 text-white p-8">Loading Workspace...</div>;

    return (
        <div className="min-h-screen bg-gray-900 text-white flex flex-col h-screen">
            <header className="bg-gray-800 p-4 shadow-md flex items-center justify-between flex-shrink-0">
                <Link to="/dashboard" className="text-blue-400 hover:underline">&larr; Back to Dashboard</Link>
                <h1 className="text-2xl font-bold">{workspace?.name}</h1>
                <div className="flex items-center gap-4">
                    <button onClick={handleStartDailyQuiz} className="bg-yellow-600 hover:bg-yellow-700 font-bold py-2 px-4 rounded-md">
                        Start Daily Quiz
                    </button>
                    <button onClick={handleSummarizeWorkspace} disabled={isSummarizing} className="bg-green-600 hover:bg-green-700 disabled:bg-gray-500 font-bold py-2 px-4 rounded-md">
                        {isSummarizing ? '...' : 'Summarize'}
                    </button>
                    <button onClick={() => navigate(`/study-plan/${workspaceId}`)} className="bg-purple-600 hover:bg-purple-700 font-bold py-2 px-4 rounded-md">
                        View Study Plan
                    </button>
                </div>
            </header>

            <div className="flex flex-grow overflow-hidden">
                <aside className="w-1/4 bg-gray-800 p-4 flex flex-col flex-shrink-0 overflow-y-auto">
                    <div className="flex-grow">
                        <h2 className="text-xl font-bold mb-4">Documents</h2>
                        <div className="space-y-2">
                            {files.map(file => (
                                <div key={file.id} className="bg-gray-700 p-2 rounded">
                                    <div className="flex justify-between items-center">
                                        <p className="truncate flex-grow mr-2">{file.filename}</p>
                                        <button 
                                            onClick={() => handleGenerateQuiz(file.id)}
                                            disabled={isGeneratingQuiz === file.id}
                                            className="bg-blue-600 hover:bg-blue-700 disabled:bg-gray-500 text-white text-xs font-bold py-1 px-2 rounded-md flex-shrink-0"
                                        >
                                            {isGeneratingQuiz === file.id ? '...' : 'Quiz'}
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                    <div className="flex-shrink-0 mt-6">
                        <h2 className="text-xl font-bold mb-4">Upload New PDF</h2>
                        <form onSubmit={handleFileUpload}>
                            <input
                                id="file-input" type="file" onChange={handleFileChange} accept=".pdf"
                                className="w-full mb-2 file:mr-4 file:py-2 file:px-4 file:rounded-md file:border-0 file:text-sm file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"
                            />
                            <button type="submit" disabled={isUploading} className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-gray-500 text-white font-bold py-2 px-4 rounded-md">
                                {isUploading ? 'Uploading...' : 'Upload'}
                            </button>
                        </form>
                    </div>
                </aside>

                <main className="flex-grow flex flex-col">
                    <div className="flex border-b border-gray-700">
                        <button onClick={() => setActiveTab('chat')} className={`py-2 px-4 font-semibold ${activeTab === 'chat' ? 'border-b-2 border-blue-500 text-white' : 'text-gray-400'}`}>
                            Chat Assistant
                        </button>
                        <button onClick={() => setActiveTab('analytics')} className={`py-2 px-4 font-semibold ${activeTab === 'analytics' ? 'border-b-2 border-blue-500 text-white' : 'text-gray-400'}`}>
                            My Progress
                        </button>
                    </div>

                    {activeTab === 'chat' && (
                        <>
                            <div className="flex-grow p-4 overflow-y-auto">
                                <div className="max-w-3xl mx-auto space-y-4">
                                    {messages.map((msg, index) => (
                                        <div key={index} className={`flex ${msg.sender === 'user' ? 'justify-end' : 'justify-start'}`}>
                                            <div className={`max-w-lg p-3 rounded-lg ${msg.sender === 'user' ? 'bg-blue-600' : 'bg-gray-700'}`}>
                                                <p style={{ whiteSpace: 'pre-wrap' }}>{msg.text}</p>
                                            </div>
                                        </div>
                                    ))}
                                    {isAiLoading && <div className="flex justify-start"><div className="p-3 rounded-lg bg-gray-700">Thinking...</div></div>}
                                    <div ref={chatEndRef} />
                                </div>
                            </div>
                            <footer className="p-4 bg-gray-900 border-t border-gray-700">
                                <form onSubmit={handleSendMessage} className="max-w-3xl mx-auto flex gap-4">
                                    <input type="text" value={userInput} onChange={(e) => setUserInput(e.target.value)}
                                        placeholder="Ask a question about any document in this workspace..."
                                        className="flex-grow px-4 py-2 bg-gray-700 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500" disabled={isAiLoading}/>
                                    <button type="submit" disabled={isAiLoading} className="bg-blue-600 hover:bg-blue-700 disabled:bg-gray-500 text-white font-bold py-2 px-4 rounded-md">
                                        Send
                                    </button>
                                </form>
                            </footer>
                        </>
                    )}

                    {activeTab === 'analytics' && <WorkspaceAnalytics />}
                </main>
            </div>

            {showSummaryModal && (
                <div className="fixed inset-0 bg-black bg-opacity-75 flex items-center justify-center p-4 z-50">
                    <div className="bg-gray-800 rounded-lg shadow-xl max-w-2xl w-full max-h-[80vh] flex flex-col">
                        <div className="p-4 border-b border-gray-700 flex justify-between items-center">
                            <h2 className="text-2xl font-bold">Workspace Summary</h2>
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