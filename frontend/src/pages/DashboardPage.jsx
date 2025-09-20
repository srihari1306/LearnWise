import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import { Link } from 'react-router-dom';
import { RadialBarChart, RadialBar, Legend, ResponsiveContainer } from 'recharts';
import { useNavigate } from 'react-router-dom';

export default function DashboardPage() {
  const { user, logout } = useAuth();
  const [workspaces, setWorkspaces] = useState([]);
  const [newWorkspaceName, setNewWorkspaceName] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const navigate = useNavigate();
  const [progress, setProgress] = useState({ items_learned: 0, items_due_for_review: 0 });


    useEffect(() => {
        const fetchData = async () => {
            setIsLoading(true);
            try {
                const [workspacesRes, progressRes] = await Promise.all([
                    axios.get('/api/workspaces'),
                    axios.get('/api/progress')
                ]);
                setWorkspaces(workspacesRes.data);
                setProgress(progressRes.data);
            } catch (error) {
                console.error('Failed to fetch dashboard data:', error);
            } finally {
                setIsLoading(false);
            }
        };
        fetchData();
    }, []);

  // Handle creating a new workspace
  const handleCreateWorkspace = async (e) => {
    e.preventDefault();
    if (!newWorkspaceName.trim()) return;
    try {
      const response = await axios.post('/api/workspaces', { name: newWorkspaceName });
      setWorkspaces([...workspaces, response.data]); // Add new workspace to the list
      setNewWorkspaceName(''); // Clear the input field
    } catch (error) {
      console.error('Failed to create workspace:', error);
      alert('Could not create workspace.');
    }
  };

  // Handle deleting a workspace
  const handleDeleteWorkspace = async (workspaceId) => {
    if (!window.confirm('Are you sure you want to delete this workspace?')) return;
    try {
      await axios.delete(`/api/workspaces/${workspaceId}`);
      setWorkspaces(workspaces.filter(ws => ws.id !== workspaceId)); // Remove from list
    } catch (error) {
      console.error('Failed to delete workspace:', error);
      alert('Could not delete workspace.');
    }
  };

    // --- Add a handler for starting the daily review ---
    const handleStartDailyReview = async () => {
        try {
            const response = await axios.get('/api/daily_quiz');
            if (response.data.questions.length === 0) {
                alert("You have no items to review today!");
                return;
            }
            // Navigate to the quiz page, passing the questions via state
            navigate('/quiz/daily', { state: { quizData: response.data } });
        } catch (error) {
            console.error('Failed to start daily review:', error);
            alert('Could not start the daily review session.');
        }
    };

    // Chart data
    const chartData = [
        {
            name: 'Learned',
            value: progress.items_learned,
            fill: '#8884d8', // A nice purple
        },
        {
            name: 'Due for Review',
            value: progress.items_due_for_review,
            fill: '#facc15', // Tailwind yellow-400
        },
    ];

  return (
    <div className="min-h-screen bg-gray-900 text-white">
      <header className="bg-gray-800 p-4 flex justify-between items-center">
        <h1 className="text-2xl font-bold">LearnWise</h1>
        <div>
          <span className="mr-4">Welcome, {user?.username}</span>
          <button onClick={logout} className="bg-red-600 hover:bg-red-700 text-white font-bold py-2 px-4 rounded-md">
            Logout
          </button>
        </div>
      </header>

      <main className="p-8">
        <div className="max-w-4xl mx-auto">
                {/* --- NEW: Progress Section --- */}
                    <div className="mb-8">
                        <h2 className="text-3xl font-bold mb-4">Your Progress</h2>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
                            <div className="bg-gray-800 p-6 rounded-lg text-center">
                                <p className="text-4xl font-bold">{progress.items_learned}</p>
                                <p className="text-gray-400">Total Items Learned</p>
                            </div>
                            <div className="bg-gray-800 p-6 rounded-lg text-center">
                                <p className="text-4xl font-bold text-yellow-400">{progress.items_due_for_review}</p>
                                <p className="text-gray-400">Items Due for Review</p>
                            </div>
                            <div className="bg-blue-600 p-6 rounded-lg flex items-center justify-center">
                                <button
                                    onClick={handleStartDailyReview}
                                    disabled={progress.items_due_for_review === 0}
                                    className="text-xl font-bold disabled:opacity-50 disabled:cursor-not-allowed"
                                >
                                    Start Daily Review
                                </button>
                            </div>
                        </div>
                        <div className="bg-gray-800 p-4 rounded-lg h-[300px]"> {/* Added a fixed height to the container */}
                            <ResponsiveContainer width="100%" height="100%">
                                <RadialBarChart
                                    innerRadius="10%"
                                    outerRadius="80%"
                                    data={chartData}
                                    startAngle={90}
                                    endAngle={-270}
                                >
                                    <RadialBar
                                        minAngle={15}
                                        label={{ position: 'insideStart', fill: '#fff' }}
                                        background
                                        clockWise
                                        dataKey="value"
                                    />
                                    <Legend
                                        iconSize={10}
                                        layout="vertical"
                                        verticalAlign="middle"
                                        align="right"
                                        wrapperStyle={{ lineHeight: '24px', color: 'white' }}
                                    />
                                    {/* Custom Tooltip if needed, but the default can be fine */}
                                    {/* <Tooltip contentStyle={{ backgroundColor: '#4b5563', border: 'none', borderRadius: '4px' }} /> */}
                                </RadialBarChart>
                            </ResponsiveContainer>
                        </div>
                    </div>
                    <hr className="border-gray-700 my-8" />
          <h2 className="text-3xl font-bold mb-6">Your Workspaces</h2>

          {/* Create Workspace Form */}
          <form onSubmit={handleCreateWorkspace} className="mb-8 flex gap-4">
            <input
              type="text"
              value={newWorkspaceName}
              onChange={(e) => setNewWorkspaceName(e.target.value)}
              placeholder="New workspace name (e.g., 'Physics 101')"
              className="flex-grow px-4 py-2 bg-gray-700 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <button type="submit" className="bg-blue-600 hover:bg-blue-700 text-white font-bold py-2 px-4 rounded-md">
              Create
            </button>
          </form>

          {/* Workspaces List */}
          {isLoading ? (
            <p>Loading workspaces...</p>
          ) : (
            <div className="space-y-4">
              {workspaces.length > 0 ? (
                workspaces.map(ws => (
                    <div key={ws.id} className="bg-gray-800 p-4 rounded-lg flex justify-between items-center hover:bg-gray-700 transition-colors">
                        <Link to={`/workspace/${ws.id}`} className="flex-grow">
                        <h3 className="text-xl">{ws.name}</h3>
                        </Link>
                        <button onClick={() => handleDeleteWorkspace(ws.id)} className="bg-red-500 hover:bg-red-600 text-white font-bold py-1 px-3 rounded-md ml-4">
                        Delete
                        </button>
                    </div>
                ))
              ) : (
                <p>You don't have any workspaces yet. Create one above to get started!</p>
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}