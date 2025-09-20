import React, { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import axios from 'axios';

export default function WorkspacePage() {
  const navigate = useNavigate();
  const { workspaceId } = useParams(); // Get the ID from the URL
  const [workspace, setWorkspace] = useState(null);
  const [files, setFiles] = useState([]);
  const [selectedFile, setSelectedFile] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isUploading, setIsUploading] = useState(false);
  const [showDeadlineModal, setShowDeadlineModal] = useState(false);
  const [selectedPdfId, setSelectedPdfId] = useState(null);
  const [deadline, setDeadline] = useState('');

  // Fetch workspace details and files on component mount
  useEffect(() => {
    const fetchWorkspaceData = async () => {
      try {
        const response = await axios.get(`/api/workspaces/${workspaceId}`);
        setWorkspace(response.data);
        setFiles(response.data.files);
      } catch (error) {
        console.error("Failed to fetch workspace data:", error);
      } finally {
        setIsLoading(false);
      }
    };
    fetchWorkspaceData();
  }, [workspaceId]);

  const handleFileChange = (e) => {
    setSelectedFile(e.target.files[0]);
  };

  const handleFileUpload = async (e) => {
    e.preventDefault();
    if (!selectedFile) {
      alert("Please select a file to upload.");
      return;
    }
    setIsUploading(true);
    const formData = new FormData();
    formData.append('file', selectedFile);
    formData.append('workspace_id', workspaceId);

    try {
      const response = await axios.post('/api/upload_pdf', formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });
      // Add the new file to the list for instant UI update
      setFiles([...files, response.data]);
      setSelectedFile(null); // Clear the file input
      alert("File uploaded successfully!");
    } catch (error) {
      console.error("File upload failed:", error);
      alert("File upload failed. Please try again.");
    } finally {
      setIsUploading(false);
    }
  };

    // --- Functions to handle the modal ---
    const openDeadlineModal = (pdfId) => {
        setSelectedPdfId(pdfId);
        // Set default deadline to one month from today
        const today = new Date();
        today.setMonth(today.getMonth() + 1);
        setDeadline(today.toISOString().split('T')[0]);
        setShowDeadlineModal(true);
    };

    const handleGenerateWithDeadline = () => {
        if (!deadline) {
            alert("Please select a deadline.");
            return;
        }
        setShowDeadlineModal(false);
        // Navigate to the study plan page, passing the deadline in the state
        navigate(`/study-plan/${selectedPdfId}`, { state: { deadline: deadline } });
    };


  if (isLoading) {
    return <div className="min-h-screen bg-gray-900 text-white p-8">Loading...</div>;
  }

  return (
    <div className="min-h-screen bg-gray-900 text-white">
      <header className="bg-gray-800 p-4">
        <Link to="/dashboard" className="text-blue-400 hover:underline">&larr; Back to Dashboard</Link>
      </header>
      <main className="p-8 max-w-4xl mx-auto">
        <h1 className="text-4xl font-bold mb-6">{workspace?.name}</h1>

        {/* File Upload Form */}
        <div className="bg-gray-800 p-6 rounded-lg mb-8">
          <h2 className="text-2xl font-bold mb-4">Upload New PDF</h2>
          <form onSubmit={handleFileUpload} className="flex gap-4">
            <input
              type="file"
              onChange={handleFileChange}
              accept=".pdf"
              className="flex-grow file:mr-4 file:py-2 file:px-4 file:rounded-md file:border-0 file:text-sm file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"
            />
            <button type="submit" disabled={isUploading} className="bg-blue-600 hover:bg-blue-700 disabled:bg-gray-500 text-white font-bold py-2 px-4 rounded-md">
              {isUploading ? 'Uploading...' : 'Upload'}
            </button>
          </form>
        </div>

        {/* List of Uploaded Files */}
        <div>
          <h2 className="text-2xl font-bold mb-4">Uploaded Files</h2>
          <div className="space-y-4">
            {files.length > 0 ? (
            files.map(file => (
                <div key={file.id} className="bg-gray-800 p-4 rounded-lg flex justify-between items-center">
                    <Link to={`/study/${file.id}`} className="flex-grow">
                        <p className="text-lg hover:text-blue-400 transition-colors">{file.filename}</p>
                    </Link>
                    {/* Add this Link/Button */}
                    <button onClick={() => openDeadlineModal(file.id)} className="bg-purple-600 hover:bg-purple-700 text-white font-bold py-1 px-3 rounded-md ml-4">
                        Generate Plan
                    </button>
                </div>
            ))
            ) : (
              <p>No files have been uploaded to this workspace yet.</p>
            )}
          </div>
        </div>
      </main>
                  {showDeadlineModal && (
                <div className="fixed inset-0 bg-black bg-opacity-75 flex items-center justify-center p-4 z-50">
                    <div className="bg-gray-800 rounded-lg shadow-xl max-w-sm w-full p-6">
                        <h2 className="text-2xl font-bold mb-4">Set Your Deadline</h2>
                        <p className="text-gray-400 mb-6">When is your exam or final date for this subject?</p>
                        <input
                            type="date"
                            value={deadline}
                            onChange={(e) => setDeadline(e.target.value)}
                            className="w-full px-3 py-2 bg-gray-700 rounded-md text-white mb-6"
                            min={new Date().toISOString().split('T')[0]} // Cannot select past dates
                        />
                        <div className="flex justify-end gap-4">
                            <button onClick={() => setShowDeadlineModal(false)} className="bg-gray-600 hover:bg-gray-700 text-white font-bold py-2 px-4 rounded-md">
                                Cancel
                            </button>
                            <button onClick={handleGenerateWithDeadline} className="bg-blue-600 hover:bg-blue-700 text-white font-bold py-2 px-4 rounded-md">
                                Generate
                            </button>
                        </div>
                    </div>
                </div>
            )}
    </div>
  );
}