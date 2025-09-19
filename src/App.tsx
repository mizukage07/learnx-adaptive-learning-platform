import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import Index from "./pages/Index";
import CreateFlashcard from "./pages/CreateFlashcard";
import Flashcards from "./pages/Flashcards";
import UploadMaterial from "./pages/UploadMaterial";
import Library from "./pages/Library";
import AdaptiveStudy from "./pages/AdaptiveStudy";
import Material from "./pages/Material";
import Login from "./pages/Login";
import Progress from "./pages/Progress";
import ProtectedRoute from "./auth/ProtectedRoute";
import NotFound from "./pages/NotFound";
import Testing from "./pages/Testing";

const queryClient = new QueryClient();

const App = () => (
  <ErrorBoundary>
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<Index />} />
            <Route path="/login" element={<Login />} />
            <Route path="/create-flashcard" element={<CreateFlashcard />} />
            <Route path="/flashcards" element={<Flashcards />} />
            <Route path="/upload" element={<UploadMaterial />} />
            <Route path="/library" element={<Library />} />
            <Route path="/progress" element={<Progress />} />
            <Route path="/study/:materialId" element={
              <ProtectedRoute>
                <AdaptiveStudy />
              </ProtectedRoute>
            } />
            <Route path="/material/:materialId" element={
              <ProtectedRoute>
                <Material />
              </ProtectedRoute>
            } />
            <Route path="/testing" element={<Testing />} />
            {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
            <Route path="*" element={<NotFound />} />
          </Routes>
        </BrowserRouter>
      </TooltipProvider>
    </QueryClientProvider>
  </ErrorBoundary>
);

export default App;
