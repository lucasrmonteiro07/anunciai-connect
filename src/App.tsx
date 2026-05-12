import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { Suspense, lazy } from "react";
import { useKeepAlive } from "@/hooks/useKeepAlive";

// Lazy load das páginas para melhor performance
const Index = lazy(() => import("./pages/Index"));
const About = lazy(() => import("./pages/About"));
const Contact = lazy(() => import("./pages/Contact"));
const Login = lazy(() => import("./pages/Login"));
const Anunciar = lazy(() => import("./pages/Anunciar"));
const Profile = lazy(() => import("./pages/Profile"));
const EditarAnuncio = lazy(() => import("./pages/EditarAnuncio"));
const MeusAnuncios = lazy(() => import("./pages/MeusAnuncios"));
const NotFound = lazy(() => import("./pages/NotFound"));
const ServiceDetail = lazy(() => import("./pages/ServiceDetail"));
const PaymentSuccess = lazy(() => import("./pages/PaymentSuccess"));
const GerenciarPagamento = lazy(() => import("./pages/GerenciarPagamento"));
const Admin = lazy(() => import("./pages/Admin"));
const VIP = lazy(() => import("./pages/VIP"));

const LoadingSpinner = () => (
  <div className="min-h-screen flex items-center justify-center">
    <div className="animate-spin rounded-full h-32 w-32 border-b-2 border-primary"></div>
  </div>
);

const AppRoutes = () => {
  useKeepAlive();
  return (
    <>
      <Toaster />
      <Sonner />
      <Suspense fallback={<LoadingSpinner />}>
        <Routes>
          <Route path="/" element={<Index />} />
          <Route path="/sobre" element={<About />} />
          <Route path="/contato" element={<Contact />} />
          <Route path="/login" element={<Login />} />
          <Route path="/anunciar" element={<Anunciar />} />
          <Route path="/perfil" element={<Profile />} />
          <Route path="/editar-anuncio/:id" element={<EditarAnuncio />} />
          <Route path="/meus-anuncios" element={<MeusAnuncios />} />
          <Route path="/plano" element={<VIP />} />
          <Route path="/payment-success" element={<PaymentSuccess />} />
          <Route path="/gerenciar-pagamento" element={<GerenciarPagamento />} />
          <Route path="/admin" element={<Admin />} />
          <Route path="/anuncio/:id" element={<ServiceDetail />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
    </>
  );
};

const App = () => (
  <BrowserRouter>
    <AppRoutes />
  </BrowserRouter>
);

export default App;
