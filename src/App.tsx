import { BrowserRouter, Routes, Route } from 'react-router-dom';
import FeedList from './pages/FeedList';
import StoryDetail from './pages/StoryDetail';
import './App.css';

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<FeedList />} />
        <Route path="/story/:id" element={<StoryDetail />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
