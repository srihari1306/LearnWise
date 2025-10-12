import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import { Link } from 'react-router-dom';
// Note: We are removing Recharts for now to simplify. We can add it back later.

export default function DashboardPage() {
  const { user, logout } = useAuth();
  const [workspaces, setWorkspaces] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  // --- NEW: State for the "Create Workspace" modal ---
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newWorkspaceName, setNewWorkspaceName] = useState('');
  const [newWorkspaceDeadline, setNewWorkspaceDeadline] = useState('');

  // Fetch workspaces when the component mounts
  useEffect(() => {
    const fetchWorkspaces = async () => {
      try {
        const response = await axios.get('/api/workspaces');
        setWorkspaces(response.data);
      } catch (error) {
        console.error('Failed to fetch workspaces:', error);
      } finally {
        setIsLoading(false);
      }
    };
    fetchWorkspaces();
  }, []);

  // --- NEW: Updated function to create a workspace with a deadline ---
  const handleCreateWorkspace = async (e) => {
    e.preventDefault();
    if (!newWorkspaceName.trim() || !newWorkspaceDeadline) {
      alert("Please provide both a name and a deadline.");
      return;
    }
    try {
      const response = await axios.post('/api/workspaces', {
        name: newWorkspaceName,
        deadline: newWorkspaceDeadline
      });
      setWorkspaces([...workspaces, response.data]); // Add new workspace to the list
      // Close modal and reset fields
      setShowCreateModal(false);
      setNewWorkspaceName('');
      setNewWorkspaceDeadline('');
    } catch (error) {
      console.error('Failed to create workspace:', error);
      alert('Could not create workspace.');
    }
  };

  // Handle deleting a workspace
  const handleDeleteWorkspace = async (workspaceId) => {
    if (!window.confirm('Are you sure you want to delete this workspace? This will delete all associated files and progress.')) return;
    try {
      await axios.delete(`/api/workspaces/${workspaceId}`);
      setWorkspaces(workspaces.filter(ws => ws.id !== workspaceId)); // Remove from list
    } catch (error) {
      console.error('Failed to delete workspace:', error);
      alert('Could not delete workspace.');
    }
  };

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
          <div className="flex justify-between items-center mb-6">
            <h2 className="text-3xl font-bold">Your Workspaces</h2>
            {/* --- NEW: Button to open the modal --- */}
            <button onClick={() => setShowCreateModal(true)} className="bg-blue-600 hover:bg-blue-700 text-white font-bold py-2 px-4 rounded-md">
              + Create New Workspace
            </button>
          </div>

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
                <p>You don't have any workspaces yet. Create one to get started!</p>
              )}
            </div>
          )}
        </div>
      </main>

      {/* --- NEW: The "Create Workspace" Modal --- */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-black bg-opacity-75 flex items-center justify-center p-4 z-50">
          <div className="bg-gray-800 rounded-lg shadow-xl max-w-sm w-full">
            <form onSubmit={handleCreateWorkspace} className="p-6">
              <h2 className="text-2xl font-bold mb-4">New Study Workspace</h2>
              <div className="mb-4">
                <label className="block mb-2">Workspace Name</label>
                <input
                  type="text"
                  value={newWorkspaceName}
                  onChange={(e) => setNewWorkspaceName(e.target.value)}
                  placeholder="e.g., 'DSV Exam Prep'"
                  className="w-full px-3 py-2 bg-gray-700 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div className="mb-6">
                <label className="block mb-2">Final Deadline</label>
                <input
                  type="date"
                  value={newWorkspaceDeadline}
                  onChange={(e) => setNewWorkspaceDeadline(e.target.value)}
                  className="w-full px-3 py-2 bg-gray-700 rounded-md"
                  min={new Date().toISOString().split('T')[0]}
                />
              </div>
              <div className="flex justify-end gap-4">
                <button type="button" onClick={() => setShowCreateModal(false)} className="bg-gray-600 hover:bg-gray-700 text-white font-bold py-2 px-4 rounded-md">
                  Cancel
                </button>
                <button type="submit" className="bg-blue-600 hover:bg-blue-700 text-white font-bold py-2 px-4 rounded-md">
                  Create
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}