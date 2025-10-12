import React, { useState, useEffect } from 'react';
import { useParams, Link, useLocation } from 'react-router-dom';
import axios from 'axios';

export default function QuizPage() {
    const { quizId } = useParams();
    const location = useLocation();
    const originWorkspaceId = location.state?.workspaceId;
    const [quizData, setQuizData] = useState(null);
    const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
    const [selectedAnswers, setSelectedAnswers] = useState({});
    const [score, setScore] = useState(null);
    const [isLoading, setIsLoading] = useState(true);

    useEffect(() => {
        const fetchQuiz = async () => {
            setIsLoading(true);
            try {
                // If data is passed via state (from daily review), use it
                if (location.state?.quizData) {
                    setQuizData(location.state.quizData);
                } else { // Otherwise, fetch it using the ID from the URL
                    const response = await axios.get(`/api/quiz/${quizId}`);
                    setQuizData(response.data);
                }
            } catch (error) {
                console.error("Failed to fetch quiz:", error);
            } finally {
                setIsLoading(false);
            }
        };
        fetchQuiz();
    }, [quizId, location.state]);

    const handleAnswerSelect = (questionId, optionId) => {
        setSelectedAnswers({ ...selectedAnswers, [questionId]: optionId });
    };

    const handleSubmit = async () => {
        try {
            // Use the correct ID for submission
            const submissionQuizId = quizData.id === 'daily' ? null : quizData.id;
            const response = await axios.post('/api/submit_quiz', {
                quiz_id: submissionQuizId, // Can be null for daily quiz if backend handles it
                answers: selectedAnswers
            });
            setScore(response.data.score);
        } catch (error) {
            console.error("Failed to submit quiz:", error);
            alert("There was an error submitting your quiz.");
        }
    };

    if (isLoading) return <div className="min-h-screen bg-gray-900 text-white p-8">Loading Quiz...</div>;
    if (!quizData) return <div className="min-h-screen bg-gray-900 text-white p-8">Quiz not found.</div>;

    const currentQuestion = quizData.questions[currentQuestionIndex];
    const isLastQuestion = currentQuestionIndex === quizData.questions.length - 1;

    if (score !== null) {
        return (
            <div className="min-h-screen bg-gray-900 text-white flex items-center justify-center">
                <div className="bg-gray-800 p-8 rounded-lg text-center">
                    <h2 className="text-3xl font-bold mb-4">Quiz Complete!</h2>
                    <p className="text-xl mb-6">Your score: <span className="font-bold text-green-400">{score.toFixed(2)}%</span></p>
                    
                    {/* --- THIS IS THE UPDATED LINK --- */}
                    <Link 
                        to={`/workspace/${originWorkspaceId}`} 
                        className="bg-blue-600 hover:bg-blue-700 text-white font-bold py-2 px-4 rounded-md"
                    >
                        Back to Workspace
                    </Link>
                </div>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-gray-900 text-white p-8 flex flex-col items-center">
            <div className="bg-gray-800 p-8 rounded-lg w-full max-w-2xl">
                <p className="text-sm text-gray-400 mb-2">Question {currentQuestionIndex + 1} of {quizData.questions.length}</p>
                <h2 className="text-2xl font-bold mb-6">{currentQuestion.text}</h2>
                <div className="space-y-4">
                    {currentQuestion.options.map(option => (
                        <div
                            key={option.id}
                            onClick={() => handleAnswerSelect(currentQuestion.id, option.id)}
                            className={`p-4 rounded-md cursor-pointer border-2 transition-colors ${selectedAnswers[currentQuestion.id] === option.id ? 'bg-blue-500 border-blue-400' : 'bg-gray-700 border-transparent hover:bg-gray-600'}`}
                        >
                            {option.text}
                        </div>
                    ))}
                </div>
                <div className="mt-8 text-right">
                    {isLastQuestion ? (
                        <button onClick={handleSubmit} className="bg-green-600 hover:bg-green-700 text-white font-bold py-2 px-4 rounded-md">
                            Submit Quiz
                        </button>
                    ) : (
                        <button onClick={() => setCurrentQuestionIndex(currentQuestionIndex + 1)} className="bg-blue-600 hover:bg-blue-700 text-white font-bold py-2 px-4 rounded-md">
                            Next &rarr;
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
}