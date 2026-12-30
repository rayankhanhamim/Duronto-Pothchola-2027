import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { BrandProvider } from './context/BrandContext';
import Home from './pages/Home';
import Results from './pages/Results';
import Certificate from './pages/Certificate';
import Checker from './pages/Checker';
import Admin from './pages/Admin';

export default function App() {
  return (
    <BrandProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/results" element={<Results />} />
          <Route path="/certificate" element={<Certificate />} />
          <Route path="/checker" element={<Checker />} />
          <Route path="/admin" element={<Admin />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </BrandProvider>
  );
}
