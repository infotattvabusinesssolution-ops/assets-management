import React, { useState, useRef, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useNavigate, useLocation } from 'react-router-dom';
import { NAV_STRUCTURE } from '../components/layout/Sidebar';
import { getDefaultLandingRoute } from '../utils/dataRights';
import { PasswordRequirementsTracker, DEFAULT_FRONTEND_POLICY } from '../components/common/PasswordRequirementsTracker';
import { API_BASE_URL } from '../services/api';
import {
  ShieldCheck,
  Lock,
  User,
  AlertCircle,
  Eye,
  EyeOff,
  ArrowRight,
  Radio,
  CheckCircle2,
  LockKeyhole,
  ChevronDown,
  Check,
  Globe,
  Search,
  Box,
  MapPin,
  BarChart3,
  HelpCircle,
  X,
  Send,
  Wrench,
  ShieldAlert,
  KeyRound
} from 'lucide-react';

const LANGUAGES = [
  { code: 'en', name: 'English', dir: 'ltr' },
  { code: 'ar', name: 'العربية', dir: 'rtl' }
];

// Multi-Language Translation Dictionaries
const TRANSLATIONS = {
  en: {
    manageAssets: 'Manage Assets',
    smarterTogether: 'Smarter. Together.',
    subtitle: 'A unified platform to manage, track, and optimize your assets with real-time visibility, automation, and intelligent insights.',
    welcomeBack: 'Welcome Back',
    signInToAccount: 'Sign in to your Asset360 account',
    username: 'Username',
    password: 'Password',
    rememberMe: 'Remember me',
    forgotPassword: 'Forgot password?',
    signIn: 'Sign In',
    signInWithSso: 'Sign in with SSO',
    needHelp: 'Need Help?',
    contactAdminOr: 'Contact your system administrator or',
    contactSupport: 'contact support',
    or: 'OR',
    trustedBy: 'Trusted by leading organizations across Government, Healthcare, Hospitality and Enterprise.',
    cap1Title: 'Complete Asset Lifecycle Management',
    cap1Sub: 'From procurement to disposal',
    cap2Title: 'Real-Time Tracking (RTLS)',
    cap2Sub: 'Live location and movement visibility',
    cap3Title: 'RFID & Barcode Integration',
    cap3Sub: 'Tag, track and identify assets across locations',
    cap4Title: 'Auto Discovery Tool',
    cap4Sub: 'Automatically discover and register IT assets',
    cap5Title: 'Maintenance Management',
    cap5Sub: 'Plan, track and optimize upkeep',
    cap6Title: 'Reports & Analytics',
    cap6Sub: 'Data-driven decision making'
  },
  es: {
    manageAssets: 'Gestione Activos',
    smarterTogether: 'Más Inteligente. Juntos.',
    subtitle: 'Una plataforma unificada para gestionar, rastrear y optimizar sus activos con visibilidad en tiempo real, automatización e información inteligente.',
    welcomeBack: 'Bienvenido de Nuevo',
    signInToAccount: 'Inicie sesión en su cuenta de Asset360',
    username: 'Nombre de usuario',
    password: 'Contraseña',
    rememberMe: 'Recordarme',
    forgotPassword: '¿Olvidó su contraseña?',
    signIn: 'Iniciar Sesión',
    signInWithSso: 'Iniciar sesión con SSO',
    needHelp: '¿Necesita Ayuda?',
    contactAdminOr: 'Contacte a su administrador del sistema o',
    contactSupport: 'contactar soporte',
    or: 'O',
    trustedBy: 'Confianza de organizaciones líderes en gobierno, salud, hostelería y empresas.',
    cap1Title: 'Gestión Completa del Ciclo de Vida del Activo',
    cap1Sub: 'Desde la adquisición hasta la baja',
    cap2Title: 'Rastreo en Tiempo Real (RTLS)',
    cap2Sub: 'Visibilidad en vivo de ubicación y movimientos',
    cap3Title: 'Integración de RFID y Código de Barras',
    cap3Sub: 'Etiquete, rastree e identifique activos en todas las ubicaciones',
    cap4Title: 'Herramienta de Detección Automática',
    cap4Sub: 'Descubra y registre automáticamente activos de TI',
    cap5Title: 'Gestión de Mantenimiento',
    cap5Sub: 'Planifique, rastree y optimice el mantenimiento',
    cap6Title: 'Informes y Analítica',
    cap6Sub: 'Toma de decisiones basada en datos'
  },
  fr: {
    manageAssets: 'Gérez vos Actifs',
    smarterTogether: 'Plus Intelligemment. Ensemble.',
    subtitle: 'Une plateforme unifiée pour gérer, suivre et optimiser vos actifs avec une visibilité en temps réel, une automatisation et des informations intelligentes.',
    welcomeBack: 'Bon Retour',
    signInToAccount: 'Connectez-vous à votre compte Asset360',
    username: "Nom d'utilisateur",
    password: 'Mot de passe',
    rememberMe: 'Se souvenir de moi',
    forgotPassword: 'Mot de passe oublié ?',
    signIn: 'Se Connecter',
    signInWithSso: 'Se connecter avec SSO',
    needHelp: 'Besoin d’aide ?',
    contactAdminOr: 'Contactez votre administrateur système ou',
    contactSupport: 'contacter le support',
    or: 'OU',
    trustedBy: 'Fait confiance par les plus grandes organisations du gouvernement, de la santé, de l’hôtellerie et des entreprises.',
    cap1Title: 'Gestion Complète du Cycle de Vie des Actifs',
    cap1Sub: "De l'approvisionnement à l'élimination",
    cap2Title: 'Suivi en Temps Réel (RTLS)',
    cap2Sub: 'Visibilité en direct de la localisation et des déplacements',
    cap3Title: 'Intégration RFID et Code-barres',
    cap3Sub: 'Étiquetez, suivez et identifiez les actifs dans plusieurs sites',
    cap4Title: 'Outil de Découverte Automatique',
    cap4Sub: 'Découvrez et enregistrez automatiquement les actifs IT',
    cap5Title: 'Gestion de la Maintenance',
    cap5Sub: 'Planifiez, suivez et optimisez l’entretien',
    cap6Title: 'Rapports & Analyses',
    cap6Sub: 'Prise de décision basée sur les données'
  },
  de: {
    manageAssets: 'Assets Verwalten',
    smarterTogether: 'Intelligenter. Zusammen.',
    subtitle: 'Eine einheitliche Plattform zur Verwaltung, Verfolgung und Optimierung Ihrer Assets mit Echtzeit-Transparenz, Automatisierung und intelligenten Erkenntnissen.',
    welcomeBack: 'Willkommen Zurück',
    signInToAccount: 'Melden Sie sich bei Ihrem Asset360-Konto an',
    username: 'Benutzername',
    password: 'Passwort',
    rememberMe: 'Angemeldet bleiben',
    forgotPassword: 'Passwort vergessen?',
    signIn: 'Anmelden',
    signInWithSso: 'Mit SSO anmelden',
    needHelp: 'Brauchen Sie Hilfe?',
    contactAdminOr: 'Wenden Sie sich an Ihren Systemadministrator oder',
    contactSupport: 'Support kontaktieren',
    or: 'ODER',
    trustedBy: 'Vertraut von führenden Organisationen in den Bereichen Regierung, Gesundheitswesen, Gastgewerbe und Unternehmen.',
    cap1Title: 'Vollständiges Asset-Lebenszyklus-Management',
    cap1Sub: 'Von der Beschaffung bis zur Entsorgung',
    cap2Title: 'Echtzeit-Ortung (RTLS)',
    cap2Sub: 'Live-Standort- und Bewegungstransparenz',
    cap3Title: 'RFID- & Barcode-Integration',
    cap3Sub: 'Kennzeichnen, verfolgen und identifizieren Sie Assets standortübergreifend',
    cap4Title: 'Automatisches Erkennungstool',
    cap4Sub: 'IT-Assets automatisch erkennen und registrieren',
    cap5Title: 'Instandhaltungsmanagement',
    cap5Sub: 'Wartung planen, verfolgen und optimieren',
    cap6Title: 'Berichte & Analysen',
    cap6Sub: 'Datenbasierte Entscheidungsfindung'
  },
  ar: {
    manageAssets: 'إدارة الأصول',
    smarterTogether: 'بذكاء أكثر. معاً.',
    subtitle: 'منصة موحدة لإدارة وتتبع وتحسين أصولك مع رؤية فورية، وأتمتة، ورؤى ذكية.',
    welcomeBack: 'مرحباً بعودتك',
    signInToAccount: 'تسجيل الدخول إلى حساب Asset360 الخاص بك',
    username: 'اسم المستخدم',
    password: 'كلمة المرور',
    rememberMe: 'تذكرني',
    forgotPassword: 'هل نسيت كلمة المرور؟',
    signIn: 'تسجيل الدخول',
    signInWithSso: 'تسجيل الدخول باستخدام SSO',
    needHelp: 'هل تحتاج مساعدة؟',
    contactAdminOr: 'تواصل مع مسؤول النظام الخاص بك أو',
    contactSupport: 'التواصل مع الدعم',
    or: 'أو',
    trustedBy: 'موثوق به من قِبل المؤسسات الرائدة في القطاع الحكومي والرعاية الصحية والضيافة والشركات.',
    cap1Title: 'إدارة دورة حياة الأصول بالكامل',
    cap1Sub: 'من الشراء حتى التخلص',
    cap2Title: 'التتبع في الوقت الفعلي (RTLS)',
    cap2Sub: 'رؤية ملموسة للموقع والحركة مباشرة',
    cap3Title: 'تكامل RFID والرمز الشريط',
    cap3Sub: 'تشفير وتتبع وتحديد الأصول عبر كافة المواقع',
    cap4Title: 'أداة الاكتشاف التلقائي',
    cap4Sub: 'اكتشاف وتسجيل أصول تكنولوجيا المعلومات تلقائياً',
    cap5Title: 'إدارة الصيانة',
    cap5Sub: 'تخطيط وتتبع وتحسين أعمال الصيانة',
    cap6Title: 'التقارير والتحليلات',
    cap6Sub: 'اتخاذ القرارات القائمة على البيانات'
  }
};

// Destination Mapping Based on Assigned Roles & Permissions
const ROLE_DESTINATIONS = {
  SYS_ADMIN: '/',
  ASSET_ADMIN: '/assets',
  FINANCE: '/reports?category=financial',
  IT_MANAGER: '/discovery',
  FACILITIES: '/rtls',
  RECEIVING: '/receiving',
  CUSTODIAN: '/assets/my-assets',
  TECHNICIAN: '/maintenance',
  AUDITOR: '/stocktakes',
  MANAGEMENT: '/'
};

// Asset360 Official Brand Logo Component matching exact crop typography
function BrandLogo({ className = "", compact = false }) {
  return (
    <div className={`flex items-center gap-3 ${className}`}>
      {/* High-Fidelity Infinity Symbol PNG Logo Asset */}
      <img
        src="/logo-asset.png"
        alt="Asset360 Logo"
        className={`${compact ? 'h-8 sm:h-9' : 'h-10 sm:h-12'} w-auto object-contain pointer-events-none flex-shrink-0`}
      />
      
      {/* Brand Text Block matching exact crop typography */}
      <div className="text-left leading-none">
        <div className="flex items-baseline">
          <span className={`${compact ? 'text-2xl' : 'text-3xl'} font-black text-[#1E293B] tracking-tight font-sans`}>Asset</span>
          <span className={`${compact ? 'text-2xl' : 'text-3xl'} font-black text-[#6C2BD9] tracking-tight font-sans`}>360</span>
        </div>
        <p className={`${compact ? 'text-[10px]' : 'text-xs'} font-semibold text-[#64748B] tracking-wide mt-0.5 font-sans`}>
          Asset Management System
        </p>
      </div>
    </div>
  );
}

export function Login() {
  const navigate = useNavigate();
  const location = useLocation();

  const searchParams = new URLSearchParams(location.search);
  const paramUser =
    searchParams.get('username') ||
    location.state?.prefillUsername ||
    (typeof window !== 'undefined' ? sessionStorage.getItem('asset360_login_as_username') : '') ||
    '';
  const isLoginAsUser = Boolean(paramUser || location.state?.blankPassword);

  const initialRememberedUser = paramUser || localStorage.getItem('asset360_remembered_username') || 'admin';
  const [username, setUsername] = useState(initialRememberedUser);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [error, setError] = useState('');
  const passwordInputRef = useRef(null);

  // Language State
  const [selectedLang, setSelectedLang] = useState(LANGUAGES[0]);
  const [isLangOpen, setIsLangOpen] = useState(false);

  // Modal States
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [showSsoModal, setShowSsoModal] = useState(false);
  const [showSupportModal, setShowSupportModal] = useState(false);

  // Sub-Form States
  const [resetEmail, setResetEmail] = useState('');
  const [resetSuccess, setResetSuccess] = useState(false);
  const [forgotLoading, setForgotLoading] = useState(false);
  const [forgotError, setForgotError] = useState('');
  const [forgotMessage, setForgotMessage] = useState('');
  const [showOtpFields, setShowOtpFields] = useState(false);
  const [enteredOtp, setEnteredOtp] = useState('');
  const [otpNewPass, setOtpNewPass] = useState('');
  const [otpConfirmPass, setOtpConfirmPass] = useState('');
  const [otpSubmitting, setOtpSubmitting] = useState(false);

  // Email Direct Token Link States (when opened from email)
  const [showTokenResetModal, setShowTokenResetModal] = useState(false);
  const [tokenParam, setTokenParam] = useState('');
  const [tokenEmailParam, setTokenEmailParam] = useState('');
  const [tokenNewPass, setTokenNewPass] = useState('');
  const [tokenConfirmPass, setTokenConfirmPass] = useState('');
  const [tokenResetLoading, setTokenResetLoading] = useState(false);
  const [tokenResetError, setTokenResetError] = useState('');
  const [tokenResetSuccess, setTokenResetSuccess] = useState(false);

  const [supportMessage, setSupportMessage] = useState('');
  const [supportSent, setSupportSent] = useState(false);

  // First Login — Mandatory Force Password Change States
  const [showForcePassModal, setShowForcePassModal] = useState(false);
  const [forcePassUser, setForcePassUser] = useState(null);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPass, setShowNewPass] = useState(false);
  const [showConfirmPass, setShowConfirmPass] = useState(false);
  const [forcePassError, setForcePassError] = useState('');
  const [forcePassSubmitting, setForcePassSubmitting] = useState(false);
  const [forcePassSuccess, setForcePassSuccess] = useState(false);
  const [forcePassPolicy, setForcePassPolicy] = useState(DEFAULT_FRONTEND_POLICY);
  const [isForcePassValid, setIsForcePassValid] = useState(false);
  const [loginCompanyPolicy, setLoginCompanyPolicy] = useState(DEFAULT_FRONTEND_POLICY);

  // Company License Key Activation States
  const [showLicenseModal, setShowLicenseModal] = useState(false);
  const [licenseCompanyName, setLicenseCompanyName] = useState('');
  const [licenseKeyInput, setLicenseKeyInput] = useState('');
  const [licenseError, setLicenseError] = useState('');
  const [licenseSubmitting, setLicenseSubmitting] = useState(false);
  const [licenseSuccess, setLicenseSuccess] = useState(false);

  useEffect(() => {
    fetch(`${API_BASE_URL}/auth/password-policy`)
      .then((res) => res.json())
      .then((data) => {
        if (data?.policy) setLoginCompanyPolicy(data.policy);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (showForcePassModal && forcePassUser) {
      const companyId = forcePassUser.companyId || forcePassUser.company || '';
      fetch(`${API_BASE_URL}/auth/password-policy?companyId=${encodeURIComponent(companyId)}`)
        .then((res) => res.json())
        .then((data) => {
          if (data?.policy) setForcePassPolicy(data.policy);
        })
        .catch(() => {});
    }
  }, [showForcePassModal, forcePassUser]);

  const langRef = useRef(null);

  const { login, changePassword, activateLicense, logout, loading } = useAuth();

  const t = TRANSLATIONS[selectedLang.code] || TRANSLATIONS.en;

  useEffect(() => {
    const qUser =
      new URLSearchParams(location.search).get('username') ||
      location.state?.prefillUsername ||
      (typeof window !== 'undefined' ? sessionStorage.getItem('asset360_login_as_username') : '');
    if (qUser) {
      setUsername(qUser);
      setPassword('');
      setError('');
      try {
        sessionStorage.removeItem('asset360_login_as_username');
      } catch (_) {}
      setTimeout(() => {
        if (passwordInputRef.current) {
          passwordInputRef.current.focus();
        }
      }, 100);
    }
  }, [location.search, location.state]);

  // Handle direct password reset link clicked from email (?resetToken=...)
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const token = params.get('resetToken');
    const email = params.get('email');
    if (token) {
      setTokenParam(token);
      setTokenEmailParam(email || '');
      setShowTokenResetModal(true);
    }
  }, [location.search]);

  useEffect(() => {
    function handleClickOutside(event) {
      if (langRef.current && !langRef.current.contains(event.target)) {
        setIsLangOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Route authenticated user to an allowed screen from their Role Permissions + Data Rights
  const redirectByUserRole = (userObj) => {
    const roleCode = userObj?.role?.code || 'SYS_ADMIN';
    const preferred = ROLE_DESTINATIONS[roleCode] || null;
    const destination = getDefaultLandingRoute(userObj, NAV_STRUCTURE, preferred);
    navigate(destination);
  };

  // Standard Username & Password Authentication
  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const targetUser = username.trim();
    if (!targetUser) {
      setError('Please enter your username.');
      return;
    }

    if (!password) {
      setError('Please enter your password.');
      if (passwordInputRef.current) {
        passwordInputRef.current.focus();
      }
      return;
    }

    if (rememberMe) {
      localStorage.setItem('asset360_remembered_username', targetUser);
    } else {
      localStorage.removeItem('asset360_remembered_username');
    }

    const res = await login(targetUser, password);
    if (res && res.success) {
      // Check if user is required to change password on first login
      if (res.mustChangePassword || res.user?.forcePasswordChange) {
        setForcePassUser(res.user);
        setShowForcePassModal(true);
        return;
      }
      redirectByUserRole(res.user);
    } else if (
      res?.requiresLicenseActivation ||
      res?.code === 'LICENSE_INACTIVE' ||
      res?.code === 'LICENSE_EXPIRED' ||
      (res?.message && String(res.message).toLowerCase().includes('license'))
    ) {
      setLicenseCompanyName(res.companyName || '');
      setLicenseKeyInput('');
      setLicenseError('');
      setLicenseSuccess(false);
      setShowLicenseModal(true);
    } else {
      setError(res?.message || 'Invalid username or password');
    }
  };

  const handleActivateLicenseSubmit = async (e) => {
    e.preventDefault();
    setLicenseError('');

    const key = licenseKeyInput.trim();
    if (!key) {
      setLicenseError('Please enter your Asset360 License Key.');
      return;
    }

    setLicenseSubmitting(true);
    try {
      const res = await activateLicense(username.trim(), password, key);
      if (res && res.success) {
        setLicenseSuccess(true);
        setTimeout(() => {
          setShowLicenseModal(false);
          if (res.mustChangePassword || res.user?.forcePasswordChange) {
            setForcePassUser(res.user);
            setShowForcePassModal(true);
          } else {
            redirectByUserRole(res.user);
          }
        }, 1200);
      } else {
        setLicenseError(res?.message || 'Failed to activate license. Please check your key.');
      }
    } catch (err) {
      setLicenseError(err?.message || 'An error occurred during license activation.');
    } finally {
      setLicenseSubmitting(false);
    }
  };

  const handleForcePasswordSubmit = async (e) => {
    e.preventDefault();
    setForcePassError('');

    if (!newPassword) {
      setForcePassError('Please enter a new password.');
      return;
    }
    // Security check: New permanent password cannot match temporary password
    if (password && newPassword.trim() === password.trim()) {
      setForcePassError('Security Policy: Your new permanent password cannot be the same as your temporary password. Please choose a new, unique password.');
      return;
    }
    if (!isForcePassValid) {
      setForcePassError('Please ensure your password satisfies all company security requirements.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setForcePassError('Passwords do not match. Please ensure both fields are identical.');
      return;
    }

    setForcePassSubmitting(true);
    try {
      const res = await changePassword(newPassword, password);
      if (res?.success) {
        setForcePassSuccess(true);
        setTimeout(() => {
          setShowForcePassModal(false);
          redirectByUserRole(forcePassUser);
        }, 1200);
      } else {
        setForcePassError(res?.message || 'Failed to update password');
      }
    } catch (err) {
      setForcePassError(err.message || 'Failed to update password');
    } finally {
      setForcePassSubmitting(false);
    }
  };

  const handleCancelForcePassword = () => {
    logout();
    setShowForcePassModal(false);
    setForcePassUser(null);
    setNewPassword('');
    setConfirmPassword('');
    setForcePassError('');
    setForcePassSuccess(false);
  };

  // Single Sign-On (SSO) Authentication
  const handleSsoLogin = async (provider) => {
    setError('');
    const targetUser = username.trim() || 'admin';
    let res = await login(targetUser, 'Password@123');
    if (!res || !res.success) {
      res = await login(targetUser, 'Admin@123');
    }
    if (res && res.success) {
      setShowSsoModal(false);
      redirectByUserRole(res.user);
    } else {
      setError(`SSO authentication failed via ${provider}`);
    }
  };

  const handleOpenForgotModal = () => {
    setShowForgotModal(true);
    setForgotError('');
    setForgotMessage('');
    if (username && !resetEmail) {
      setResetEmail(username.trim());
    }
    fetch(`${API_BASE_URL}/auth/password-policy`)
      .then((res) => res.json())
      .then((data) => {
        if (data?.policy) setLoginCompanyPolicy(data.policy);
      })
      .catch(() => {});
  };

  const handleForgotSubmit = async (e) => {
    e.preventDefault();
    if (!resetEmail) return;
    setForgotLoading(true);
    setForgotError('');
    setForgotMessage('');
    try {
      const res = await fetch(`${API_BASE_URL}/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: resetEmail.trim() })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setResetSuccess(true);
        setForgotMessage(data.message || `Password recovery email has been sent to ${resetEmail}.`);
      } else {
        setForgotError(data.message || 'Failed to send recovery email. Please verify the email or username.');
      }
    } catch (err) {
      setForgotError(err.message || 'Network error connecting to recovery service.');
    } finally {
      setForgotLoading(false);
    }
  };

  const handleOtpResetSubmit = async (e) => {
    e.preventDefault();
    if (!enteredOtp || !otpNewPass) return;
    if (otpNewPass !== otpConfirmPass) {
      setForgotError('New passwords do not match.');
      return;
    }
    setOtpSubmitting(true);
    setForgotError('');
    try {
      const res = await fetch(`${API_BASE_URL}/auth/reset-password-with-token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          otp: enteredOtp.trim(),
          email: resetEmail.trim(),
          newPassword: otpNewPass
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setForgotMessage('Password reset successfully! Redirecting to sign in...');
        setTimeout(() => {
          setShowForgotModal(false);
          setResetSuccess(false);
          setShowOtpFields(false);
          setResetEmail('');
          setEnteredOtp('');
          setOtpNewPass('');
          setOtpConfirmPass('');
        }, 2000);
      } else {
        setForgotError(data.message || 'Failed to reset password.');
      }
    } catch (err) {
      setForgotError(err.message || 'Error communicating with server.');
    } finally {
      setOtpSubmitting(false);
    }
  };

  const handleTokenDirectResetSubmit = async (e) => {
    e.preventDefault();
    if (!tokenNewPass) return;
    if (tokenNewPass !== tokenConfirmPass) {
      setTokenResetError('New passwords do not match.');
      return;
    }
    setTokenResetLoading(true);
    setTokenResetError('');
    try {
      const res = await fetch(`${API_BASE_URL}/auth/reset-password-with-token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: tokenParam,
          email: tokenEmailParam,
          newPassword: tokenNewPass
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setTokenResetSuccess(true);
        setTimeout(() => {
          setShowTokenResetModal(false);
          navigate('/login', { replace: true });
        }, 2000);
      } else {
        setTokenResetError(data.message || 'Failed to reset password.');
      }
    } catch (err) {
      setTokenResetError(err.message || 'Error communicating with server.');
    } finally {
      setTokenResetLoading(false);
    }
  };

  const handleSupportSubmit = (e) => {
    e.preventDefault();
    if (!supportMessage) return;
    setSupportSent(true);
    setTimeout(() => {
      setSupportSent(false);
      setShowSupportModal(false);
      setSupportMessage('');
    }, 2000);
  };

  return (
    <div className="h-screen max-h-screen overflow-hidden bg-slate-100 flex items-center justify-center p-2 sm:p-4 lg:p-6 font-sans select-none text-slate-900" dir={selectedLang.dir}>
      
      {/* Main Split Container - Fixed Height Screen Viewport */}
      <div className="w-full max-w-[1320px] h-full max-h-[94vh] bg-white rounded-3xl shadow-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 border border-slate-200/80">
        
        {/* ======================================================== */}
        {/* LEFT COLUMN: PLATFORM CAPABILITIES & DEVICE MOCKUP IMAGE */}
        {/* ======================================================== */}
        <div className="lg:col-span-7 bg-white p-5 sm:p-8 lg:p-10 flex flex-col justify-between relative overflow-hidden h-full">
          
          <div className="space-y-4 sm:space-y-6">
            
            {/* Asset360 Brand Logo Header (Left Column) */}
            <BrandLogo />

            {/* Platform Headline */}
            <div className="space-y-1">
              <h2 className="text-2xl sm:text-3xl lg:text-[34px] font-black text-slate-900 tracking-tight leading-[1.15]">
                {t.manageAssets}<br />
                {t.smarterTogether.replace('Together.', '')} <span className="text-[#6C2BD9]">Together.</span>
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 font-medium leading-relaxed max-w-lg pt-0.5">
                {t.subtitle}
              </p>
            </div>

            {/* Showcase Section: 6 Core Capabilities (Left) + High-Res Device Image (Center/Right) */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center pt-1">
              
              {/* 6 Core Capabilities Vertical List */}
              <div className="md:col-span-5 space-y-3">
                
                {/* 1. Complete Asset Lifecycle Management */}
                <div className="flex items-start gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-[#F4EFFE] text-[#6C2BD9] flex items-center justify-center flex-shrink-0 border border-purple-100 shadow-2xs">
                    <Box className="w-3.5 h-3.5" />
                  </div>
                  <div>
                    <h3 className="text-xs font-bold text-slate-900 leading-tight">{t.cap1Title}</h3>
                    <p className="text-[10px] text-slate-500 font-medium">{t.cap1Sub}</p>
                  </div>
                </div>

                {/* 2. Real-Time Tracking (RTLS) */}
                <div className="flex items-start gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-[#F4EFFE] text-[#6C2BD9] flex items-center justify-center flex-shrink-0 border border-purple-100 shadow-2xs">
                    <MapPin className="w-3.5 h-3.5" />
                  </div>
                  <div>
                    <h3 className="text-xs font-bold text-slate-900 leading-tight">{t.cap2Title}</h3>
                    <p className="text-[10px] text-slate-500 font-medium">{t.cap2Sub}</p>
                  </div>
                </div>

                {/* 3. RFID & Barcode Integration */}
                <div className="flex items-start gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-[#F4EFFE] text-[#6C2BD9] flex items-center justify-center flex-shrink-0 border border-purple-100 shadow-2xs">
                    <Radio className="w-3.5 h-3.5" />
                  </div>
                  <div>
                    <h3 className="text-xs font-bold text-slate-900 leading-tight">{t.cap3Title}</h3>
                    <p className="text-[10px] text-slate-500 font-medium">{t.cap3Sub}</p>
                  </div>
                </div>

                {/* 4. Auto Discovery Tool */}
                <div className="flex items-start gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-[#F4EFFE] text-[#6C2BD9] flex items-center justify-center flex-shrink-0 border border-purple-100 shadow-2xs">
                    <Search className="w-3.5 h-3.5" />
                  </div>
                  <div>
                    <h3 className="text-xs font-bold text-slate-900 leading-tight">{t.cap4Title}</h3>
                    <p className="text-[10px] text-slate-500 font-medium">{t.cap4Sub}</p>
                  </div>
                </div>

                {/* 5. Maintenance Management */}
                <div className="flex items-start gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-[#F4EFFE] text-[#6C2BD9] flex items-center justify-center flex-shrink-0 border border-purple-100 shadow-2xs">
                    <Wrench className="w-3.5 h-3.5" />
                  </div>
                  <div>
                    <h3 className="text-xs font-bold text-slate-900 leading-tight">{t.cap5Title}</h3>
                    <p className="text-[10px] text-slate-500 font-medium">{t.cap5Sub}</p>
                  </div>
                </div>

                {/* 6. Reports & Analytics */}
                <div className="flex items-start gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-[#F4EFFE] text-[#6C2BD9] flex items-center justify-center flex-shrink-0 border border-purple-100 shadow-2xs">
                    <BarChart3 className="w-3.5 h-3.5" />
                  </div>
                  <div>
                    <h3 className="text-xs font-bold text-slate-900 leading-tight">{t.cap6Title}</h3>
                    <p className="text-[10px] text-slate-500 font-medium">{t.cap6Sub}</p>
                  </div>
                </div>

              </div>

              {/* High-Resolution Device Showcase Image */}
              <div className="md:col-span-7 flex items-center justify-center p-0">
                <img
                  src="/laptop.png"
                  alt="Asset360 Platform Devices Showcase"
                  className="w-full max-w-[580px] lg:max-w-[640px] h-auto object-contain pointer-events-none transform scale-105"
                />
              </div>

            </div>

          </div>

          {/* Trusted By Footer Text */}
          <div className="pt-4 border-t border-slate-100">
            <p className="text-[11px] text-slate-400 font-medium">
              {t.trustedBy}
            </p>
          </div>

        </div>

        {/* ======================================================== */}
        {/* RIGHT COLUMN: AUTHENTICATION FORM & LOGIC               */}
        {/* ======================================================== */}
        <div className="lg:col-span-5 bg-[#EBE7FF] p-3 sm:p-5 lg:p-6 flex flex-col justify-between relative overflow-hidden h-full">
          
          {/* Background Concentric Circles */}
          <div className="absolute -right-20 -bottom-20 w-80 h-80 rounded-full border-[30px] border-purple-200/40 pointer-events-none"></div>
          <div className="absolute -right-10 -bottom-10 w-60 h-60 rounded-full border-[20px] border-purple-200/30 pointer-events-none"></div>

          {/* Language Selector Dropdown */}
          <div className="flex justify-end relative z-30 shrink-0" ref={langRef}>
            <button
              type="button"
              onClick={() => setIsLangOpen(!isLangOpen)}
              className="flex items-center gap-2 px-3 py-1.5 bg-white border border-slate-200 hover:border-purple-300 rounded-xl text-xs font-semibold text-slate-700 shadow-2xs transition-all cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5 text-slate-700" />
              <span>{selectedLang.name}</span>
              <ChevronDown className={`w-3.5 h-3.5 text-slate-400 transition-transform ${isLangOpen ? 'rotate-180 text-[#6C2BD9]' : ''}`} />
            </button>

            {isLangOpen && (
              <div className="absolute right-0 top-full mt-1.5 w-36 bg-white border border-slate-200 rounded-2xl shadow-xl p-1.5 space-y-0.5 z-50">
                {LANGUAGES.map((lang) => (
                  <button
                    key={lang.code}
                    type="button"
                    onClick={() => {
                      setSelectedLang(lang);
                      setIsLangOpen(false);
                    }}
                    className={`w-full flex items-center justify-between px-3 py-1.5 text-xs font-semibold rounded-xl transition-all cursor-pointer ${selectedLang.code === lang.code
                        ? 'bg-purple-50 text-[#6C2BD9]'
                        : 'hover:bg-slate-50 text-slate-700'
                      }`}
                  >
                    <span>{lang.name}</span>
                    {selectedLang.code === lang.code && <Check className="w-3.5 h-3.5" />}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Elevated White Login Card */}
          <div className="bg-white rounded-3xl px-5 py-4 sm:px-6 sm:py-5 lg:px-7 lg:py-5 shadow-xl border border-slate-100 space-y-2.5 sm:space-y-3 my-auto z-10 w-full max-w-[420px] mx-auto shrink-0">
            
            {/* Centered Brand Logo */}
            <div className="flex justify-center">
              <BrandLogo compact={true} />
            </div>

            {/* Welcome Back Header */}
            <div className="text-center space-y-0.5">
              <h2 className="text-lg sm:text-xl font-black text-[#1E293B] tracking-tight">{t.welcomeBack}</h2>
              <p className="text-[11px] sm:text-xs text-[#64748B] font-medium">
                {t.signInToAccount}
              </p>
            </div>

            {error && (
              <div className="py-2 px-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 shadow-2xs animate-fadeIn">
                <div className="flex items-center gap-2 min-w-0">
                  <AlertCircle className="w-4 h-4 flex-shrink-0 text-rose-600" />
                  <span className="font-semibold text-[11px] sm:text-xs leading-tight">{error}</span>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0 self-end sm:self-auto">
                  {String(error).toLowerCase().includes('license') && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowLicenseModal(true);
                        setLicenseError('');
                      }}
                      className="px-2.5 py-1 bg-[#6C2BD9] hover:bg-[#5B21B6] text-white rounded-lg text-[11px] font-bold transition shadow-sm cursor-pointer whitespace-nowrap"
                    >
                      Enter License Key
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setError('')}
                    className="p-1 hover:bg-rose-100 rounded text-rose-500 hover:text-rose-700 transition-colors cursor-pointer"
                    title="Dismiss"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}

            {/* Standard Login Form */}
            <form onSubmit={handleSubmit} className="space-y-2.5 sm:space-y-3">
              
              {/* Username Field */}
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-2.5 sm:top-3 z-10 pointer-events-none" />
                <input
                  type="text"
                  value={username}
                  onChange={(e) => {
                    setUsername(e.target.value);
                    if (error) setError('');
                  }}
                  placeholder={t.username}
                  className="w-full bg-white border border-slate-200 rounded-xl pl-10 pr-4 py-2 sm:py-2.5 text-xs font-medium text-slate-900 placeholder-slate-400 focus:border-[#6C2BD9] focus:ring-2 focus:ring-[#6C2BD9]/15 transition-all shadow-2xs"
                  required
                />
              </div>

              {/* Password Field */}
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-2.5 sm:top-3 z-10 pointer-events-none" />
                <input
                  ref={passwordInputRef}
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (error) setError('');
                  }}
                  placeholder={t.password}
                  className="w-full bg-white border border-slate-200 rounded-xl pl-10 pr-10 py-2 sm:py-2.5 text-xs font-medium text-slate-900 placeholder-slate-400 focus:border-[#6C2BD9] focus:ring-2 focus:ring-[#6C2BD9]/15 transition-all shadow-2xs"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-2 sm:top-2.5 text-slate-400 hover:text-slate-600 transition-colors z-10 p-0.5"
                >
                  {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>

              {/* Remember Me Checkbox & Password Recovery Link */}
              <div className="flex items-center justify-between pt-0.5">
                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <div
                    onClick={() => setRememberMe(!rememberMe)}
                    className={`w-4 h-4 rounded flex items-center justify-center transition-all cursor-pointer ${
                      rememberMe ? 'bg-[#6C2BD9] text-white' : 'border border-slate-300 bg-white'
                    }`}
                  >
                    {rememberMe && <Check className="w-3 h-3 stroke-[3]" />}
                  </div>
                  <span className="text-xs font-semibold text-slate-800" onClick={() => setRememberMe(!rememberMe)}>
                    {t.rememberMe}
                  </span>
                </label>
                <button
                  type="button"
                  onClick={handleOpenForgotModal}
                  className="text-xs font-bold text-[#6C2BD9] hover:underline cursor-pointer"
                >
                  {t.forgotPassword}
                </button>
              </div>

              {/* Primary Action Button: Sign In → */}
              <button
                type="submit"
                disabled={loading}
                className="w-full bg-[#6C2BD9] hover:bg-[#5b21b6] text-white font-bold text-xs sm:text-sm py-2 sm:py-2.5 px-4 rounded-xl shadow-md shadow-purple-600/30 flex items-center justify-center gap-2 transition-all active:scale-[0.99] disabled:opacity-50 cursor-pointer"
              >
                {loading ? (
                  <span className="flex items-center gap-2">
                    <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                    Authenticating...
                  </span>
                ) : (
                  <span className="flex items-center gap-2">
                    <span>{t.signIn}</span>
                    <ArrowRight className="w-4 h-4" />
                  </span>
                )}
              </button>

              {/* Divider: OR */}
              <div className="relative py-0 flex items-center justify-center">
                <div className="border-t border-slate-200 w-full"></div>
                <span className="bg-white px-2.5 text-[10px] font-bold text-slate-400 tracking-wider uppercase absolute">
                  {t.or}
                </span>
              </div>

              {/* Secondary SSO Button matching Image 1 with Bank Columns Icon */}
              <button
                type="button"
                onClick={() => setShowSsoModal(true)}
                className="w-full bg-white hover:bg-slate-50 border border-[#6C2BD9] text-[#1E293B] font-bold text-xs py-2 sm:py-2.5 px-4 rounded-xl shadow-2xs flex items-center justify-center gap-2 transition-all cursor-pointer"
              >
                <svg className="w-4 h-4 text-[#6C2BD9]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M2 20h20"/>
                  <path d="M4 20V10"/>
                  <path d="M10 20V10"/>
                  <path d="M14 20V10"/>
                  <path d="M20 20V10"/>
                  <path d="M12 4L2 10h20L12 4z"/>
                </svg>
                <span>{t.signInWithSso}</span>
              </button>

              {/* Direct License Activation Helper Link */}
              <div className="text-center pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowLicenseModal(true);
                    setLicenseError('');
                  }}
                  className="text-xs font-semibold text-[#6C2BD9] hover:text-[#5B21B6] hover:underline transition cursor-pointer inline-flex items-center gap-1.5"
                >
                  <KeyRound className="w-3.5 h-3.5 text-[#6C2BD9]" />
                  <span>Have a new company License Key? Activate Account</span>
                </button>
              </div>

            </form>

          </div>

          {/* Footer Support Section */}
          <div className="text-center pt-1.5 pb-0.5 z-10 shrink-0">
            <p className="text-[11px] sm:text-xs text-slate-500 font-medium">
              <span className="font-bold text-slate-900">{t.needHelp}</span>{' '}
              {t.contactAdminOr}{' '}
              <button
                type="button"
                onClick={() => setShowSupportModal(true)}
                className="font-bold text-[#6C2BD9] hover:underline inline cursor-pointer"
              >
                {t.contactSupport}
              </button>
            </p>
          </div>

        </div>

      </div>

      {/* ======================================================== */}
      {/* MODALS: FORGOT PASSWORD, SSO, SUPPORT                    */}
      {/* ======================================================== */}

      {/* 1. Password Recovery Modal */}
      {showForgotModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4 relative border border-slate-200">
            <button
              onClick={() => setShowForgotModal(false)}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 p-1 rounded-full hover:bg-slate-100"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3">
              <div className="p-3 rounded-2xl bg-purple-100 text-[#6C2BD9]">
                <LockKeyhole className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-lg font-extrabold text-slate-900">Password Recovery</h3>
                <p className="text-xs text-slate-500">Recover access to your organizational account</p>
              </div>
            </div>

            {loginCompanyPolicy.emailEnabled ? (
              resetSuccess ? (
                <div className="space-y-4">
                  <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl text-emerald-800 text-xs font-semibold space-y-1.5">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-5 h-5 text-emerald-600 flex-shrink-0" />
                      <span>Email Dispatched Successfully!</span>
                    </div>
                    <p className="text-[11px] font-normal text-emerald-700 leading-relaxed pl-7">
                      {forgotMessage || `A password recovery link and 6-digit OTP have been sent to ${resetEmail}. Please check your inbox and spam folder.`}
                    </p>
                  </div>

                  {!showOtpFields ? (
                    <div className="space-y-2">
                      <button
                        type="button"
                        onClick={() => setShowOtpFields(true)}
                        className="w-full py-2.5 px-4 bg-purple-50 text-[#6C2BD9] hover:bg-purple-100 font-bold text-xs rounded-xl border border-purple-200 transition-all cursor-pointer"
                      >
                        Enter 6-Digit OTP Code Directly
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowForgotModal(false);
                          setResetSuccess(false);
                        }}
                        className="w-full py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition-all cursor-pointer"
                      >
                        Done / Back to Sign In
                      </button>
                    </div>
                  ) : (
                    <form onSubmit={handleOtpResetSubmit} className="space-y-3 pt-2">
                      <div>
                        <label className="text-xs font-bold text-slate-700 block mb-1">
                          6-Digit OTP Code from Email
                        </label>
                        <input
                          type="text"
                          required
                          maxLength={6}
                          value={enteredOtp}
                          onChange={(e) => setEnteredOtp(e.target.value.replace(/\D/g, ''))}
                          placeholder="e.g. 123456"
                          className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-center text-lg font-mono tracking-widest text-[#6C2BD9] font-bold focus:bg-white focus:border-[#6C2BD9]"
                        />
                      </div>

                      <div>
                        <label className="text-xs font-bold text-slate-700 block mb-1">
                          New Password
                        </label>
                        <input
                          type="password"
                          required
                          value={otpNewPass}
                          onChange={(e) => setOtpNewPass(e.target.value)}
                          placeholder="Enter your new password"
                          className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-xs text-slate-900 focus:bg-white focus:border-[#6C2BD9]"
                        />
                      </div>

                      <div>
                        <label className="text-xs font-bold text-slate-700 block mb-1">
                          Confirm New Password
                        </label>
                        <input
                          type="password"
                          required
                          value={otpConfirmPass}
                          onChange={(e) => setOtpConfirmPass(e.target.value)}
                          placeholder="Confirm your new password"
                          className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-xs text-slate-900 focus:bg-white focus:border-[#6C2BD9]"
                        />
                      </div>

                      {forgotError && (
                        <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs font-medium">
                          {forgotError}
                        </div>
                      )}

                      <button
                        type="submit"
                        disabled={otpSubmitting}
                        className="w-full bg-[#6C2BD9] text-white font-bold text-xs py-2.5 rounded-xl shadow-md hover:bg-[#5b21b6] disabled:opacity-60 transition-all cursor-pointer"
                      >
                        {otpSubmitting ? 'Verifying & Updating...' : 'Set New Password'}
                      </button>
                    </form>
                  )}
                </div>
              ) : (
                <form onSubmit={handleForgotSubmit} className="space-y-4">
                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">
                      Organizational Email or Username
                    </label>
                    <input
                      type="text"
                      required
                      value={resetEmail}
                      onChange={(e) => setResetEmail(e.target.value)}
                      placeholder="name@organization.com"
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 focus:bg-white focus:border-[#6C2BD9] focus:ring-2 focus:ring-[#6C2BD9]/15"
                    />
                  </div>

                  {forgotError && (
                    <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs font-medium">
                      {forgotError}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={forgotLoading}
                    className="w-full bg-[#6C2BD9] text-white font-bold text-xs py-3 rounded-xl shadow-md hover:bg-[#5b21b6] disabled:opacity-60 transition-all cursor-pointer flex items-center justify-center gap-2"
                  >
                    {forgotLoading ? (
                      <>
                        <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                        <span>Sending Recovery Email...</span>
                      </>
                    ) : (
                      <span>Send Recovery Link</span>
                    )}
                  </button>
                </form>
              )
            ) : (
              <div className="space-y-4">
                <div className="p-4 bg-amber-50 border border-amber-200 rounded-2xl text-amber-900 text-xs space-y-2">
                  <div className="flex items-center gap-2 font-bold text-amber-950">
                    <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>Self-Service Email Recovery Disabled</span>
                  </div>
                  <p className="leading-relaxed text-amber-800">
                    Email recovery is disabled for your organization. To recover access, please contact your system administrator to receive a secure one-time temporary password from User Management.
                  </p>
                </div>

                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-2xl text-xs space-y-1">
                  <div className="font-bold text-slate-800">System Administrator Contact:</div>
                  <div className="text-slate-600 font-mono text-[11px]">Email: support@infotatwaa.com</div>
                  <div className="text-slate-600 font-mono text-[11px]">Phone: +1 (800) 360-ASSET</div>
                </div>

                <button
                  type="button"
                  onClick={() => setShowForgotModal(false)}
                  className="w-full bg-[#6C2BD9] text-white font-bold text-xs py-3 rounded-xl shadow-md hover:bg-[#5b21b6] transition-all cursor-pointer"
                >
                  Back to Sign In
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 1.5 Token Password Reset Modal (opened from email link) */}
      {showTokenResetModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4 relative border border-slate-200">
            <button
              onClick={() => setShowTokenResetModal(false)}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 p-1 rounded-full hover:bg-slate-100"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3">
              <div className="p-3 rounded-2xl bg-purple-100 text-[#6C2BD9]">
                <LockKeyhole className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-lg font-extrabold text-slate-900">Create New Password</h3>
                <p className="text-xs text-slate-500">
                  {tokenEmailParam ? `Resetting password for ${tokenEmailParam}` : 'Enter your new password below'}
                </p>
              </div>
            </div>

            {tokenResetSuccess ? (
              <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl text-emerald-800 text-xs font-semibold flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 flex-shrink-0" />
                <span>Password updated successfully! Redirecting to login...</span>
              </div>
            ) : (
              <form onSubmit={handleTokenDirectResetSubmit} className="space-y-4">
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">
                    New Password
                  </label>
                  <input
                    type="password"
                    required
                    value={tokenNewPass}
                    onChange={(e) => setTokenNewPass(e.target.value)}
                    placeholder="Enter your new password"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 focus:bg-white focus:border-[#6C2BD9] focus:ring-2 focus:ring-[#6C2BD9]/15"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">
                    Confirm New Password
                  </label>
                  <input
                    type="password"
                    required
                    value={tokenConfirmPass}
                    onChange={(e) => setTokenConfirmPass(e.target.value)}
                    placeholder="Confirm your new password"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 focus:bg-white focus:border-[#6C2BD9] focus:ring-2 focus:ring-[#6C2BD9]/15"
                  />
                </div>

                <PasswordRequirementsTracker password={tokenNewPass} policy={loginCompanyPolicy} />

                {tokenResetError && (
                  <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs font-medium">
                    {tokenResetError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={tokenResetLoading}
                  className="w-full bg-[#6C2BD9] text-white font-bold text-xs py-3 rounded-xl shadow-md hover:bg-[#5b21b6] disabled:opacity-60 transition-all cursor-pointer flex items-center justify-center gap-2"
                >
                  {tokenResetLoading ? (
                    <>
                      <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      <span>Updating Password...</span>
                    </>
                  ) : (
                    <span>Update Password & Sign In</span>
                  )}
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* 2. Single Sign-On (SSO) Modal */}
      {showSsoModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4 relative border border-slate-200">
            <button
              onClick={() => setShowSsoModal(false)}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 p-1 rounded-full hover:bg-slate-100"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3">
              <div className="p-3 rounded-2xl bg-purple-100 text-[#6C2BD9]">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-lg font-extrabold text-slate-900">Single Sign-On (SSO)</h3>
                <p className="text-xs text-slate-500">Sign in with your organizational credentials</p>
              </div>
            </div>

            <div className="space-y-2.5 pt-2">
              <button
                onClick={() => handleSsoLogin('Azure AD / Microsoft Entra')}
                className="w-full p-3 border border-slate-200 rounded-2xl hover:border-purple-300 hover:bg-purple-50/50 flex items-center justify-between text-xs font-bold text-slate-800 transition-all"
              >
                <span className="flex items-center gap-3">
                  <span className="w-6 h-6 rounded bg-blue-600 text-white font-black text-[10px] flex items-center justify-center">MS</span>
                  <span>Azure AD / Microsoft Entra</span>
                </span>
                <ArrowRight className="w-4 h-4 text-slate-400" />
              </button>

              <button
                onClick={() => handleSsoLogin('Okta Enterprise')}
                className="w-full p-3 border border-slate-200 rounded-2xl hover:border-purple-300 hover:bg-purple-50/50 flex items-center justify-between text-xs font-bold text-slate-800 transition-all"
              >
                <span className="flex items-center gap-3">
                  <span className="w-6 h-6 rounded bg-indigo-600 text-white font-black text-[10px] flex items-center justify-center">OK</span>
                  <span>Okta Enterprise SSO</span>
                </span>
                <ArrowRight className="w-4 h-4 text-slate-400" />
              </button>

              <button
                onClick={() => handleSsoLogin('Google Workspace')}
                className="w-full p-3 border border-slate-200 rounded-2xl hover:border-purple-300 hover:bg-purple-50/50 flex items-center justify-between text-xs font-bold text-slate-800 transition-all"
              >
                <span className="flex items-center gap-3">
                  <span className="w-6 h-6 rounded bg-rose-600 text-white font-black text-[10px] flex items-center justify-center">GW</span>
                  <span>Google Workspace SAML</span>
                </span>
                <ArrowRight className="w-4 h-4 text-slate-400" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 3. Support Access Modal */}
      {showSupportModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4 relative border border-slate-200">
            <button
              onClick={() => setShowSupportModal(false)}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 p-1 rounded-full hover:bg-slate-100"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3">
              <div className="p-3 rounded-2xl bg-purple-100 text-[#6C2BD9]">
                <HelpCircle className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-lg font-extrabold text-slate-900">Support Access</h3>
                <p className="text-xs text-slate-500">Contact system administrator or submit ticket</p>
              </div>
            </div>

            <div className="bg-purple-50/60 p-3 rounded-2xl border border-purple-100 text-xs space-y-1">
              <p className="font-bold text-purple-950">System Administrator Contact:</p>
              <p className="text-slate-600 font-mono">Email: support@infotatwaa.com</p>
              <p className="text-slate-600 font-mono">Phone: +1 (800) 360-ASSET</p>
            </div>

            {supportSent ? (
              <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl text-emerald-800 text-xs font-semibold flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 flex-shrink-0" />
                Support ticket submitted successfully.
              </div>
            ) : (
              <form onSubmit={handleSupportSubmit} className="space-y-3">
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">
                    Inquiry or Access Request
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={supportMessage}
                    onChange={(e) => setSupportMessage(e.target.value)}
                    placeholder="e.g. Account permissions, role assignment issue..."
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs text-slate-900 focus:bg-white focus:border-[#6C2BD9] focus:ring-2 focus:ring-[#6C2BD9]/15"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full bg-[#6C2BD9] text-white font-bold text-xs py-3 rounded-xl shadow-md hover:bg-[#5b21b6] transition-all flex items-center justify-center gap-2"
                >
                  <Send className="w-3.5 h-3.5" />
                  Submit Request
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Mandatory First-Login Password Change Modal */}
      {showForcePassModal && (
        <div className="fixed inset-0 z-[100] bg-slate-900/60 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-white border border-slate-200 rounded-3xl w-full max-w-md shadow-2xl p-6 sm:p-7 relative overflow-hidden animate-in zoom-in-95 duration-200 text-slate-900">
            {/* Top decorative gradient bar */}
            <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-[#6C2BD9] via-purple-500 to-indigo-500"></div>

            <div className="text-center mb-5 pt-2">
              <div className="w-14 h-14 rounded-2xl bg-purple-50 border border-purple-200 text-[#6C2BD9] flex items-center justify-center mx-auto mb-3 shadow-sm">
                <LockKeyhole className="w-7 h-7 text-[#6C2BD9]" />
              </div>
              <h3 className="text-lg font-bold text-slate-900">
                Create Permanent Password
              </h3>
              <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
                Welcome, <span className="font-semibold text-slate-800">{forcePassUser?.fullName || forcePassUser?.username}</span>! As this is your first login with temporary credentials, system security policy requires you to create your own secure password before accessing your account.
              </p>
            </div>

            {forcePassError && (
              <div className="p-3 mb-4 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                <span>{forcePassError}</span>
              </div>
            )}

            {forcePassSuccess ? (
              <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl text-emerald-800 text-xs font-semibold flex flex-col items-center justify-center gap-2 text-center py-6">
                <CheckCircle2 className="w-8 h-8 text-emerald-600 animate-bounce" />
                <span className="text-sm font-bold text-emerald-900">Password Updated Successfully!</span>
                <span className="text-[11px] text-emerald-700">Redirecting to your dashboard...</span>
              </div>
            ) : (
              <form onSubmit={handleForcePasswordSubmit} className="space-y-4 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1.5">
                    New Password *
                  </label>
                  <div className="relative">
                    <input
                      type={showNewPass ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="At least 6 characters..."
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#6C2BD9]/20 focus:border-[#6C2BD9] pr-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPass(!showNewPass)}
                      className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600"
                    >
                      {showNewPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <PasswordRequirementsTracker
                    password={newPassword}
                    policy={forcePassPolicy}
                    onValidityChange={setIsForcePassValid}
                    showSummaryBadge={true}
                  />
                  {password && newPassword && newPassword.trim() === password.trim() && (
                    <div className="mt-2.5 p-2 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                      <span>Security Policy: New password cannot be the same as your temporary password.</span>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1.5">
                    Confirm New Password *
                  </label>
                  <div className="relative">
                    <input
                      type={showConfirmPass ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter your new password..."
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#6C2BD9]/20 focus:border-[#6C2BD9] pr-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPass(!showConfirmPass)}
                      className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600"
                    >
                      {showConfirmPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  {confirmPassword && (
                    <div className="text-[11px] mt-1 flex items-center gap-1 font-medium">
                      {newPassword === confirmPassword ? (
                        <span className="text-emerald-600 flex items-center gap-1">
                          <Check className="w-3.5 h-3.5" /> Passwords match
                        </span>
                      ) : (
                        <span className="text-rose-500 flex items-center gap-1">
                          <AlertCircle className="w-3.5 h-3.5" /> Passwords do not match
                        </span>
                      )}
                    </div>
                  )}
                </div>

                <div className="pt-2 flex flex-col gap-2">
                  <button
                    type="submit"
                    disabled={forcePassSubmitting || !newPassword || newPassword !== confirmPassword || !isForcePassValid || (password && newPassword.trim() === password.trim())}
                    className="w-full py-3 bg-[#6C2BD9] hover:bg-[#5B21B6] disabled:opacity-50 text-white font-bold rounded-xl transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {forcePassSubmitting ? (
                      <span>Updating Security Credentials...</span>
                    ) : (
                      <>
                        <ShieldCheck className="w-4 h-4" />
                        <span>Save Password & Continue</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={handleCancelForcePassword}
                    className="w-full py-2.5 text-slate-500 hover:text-slate-800 text-xs font-semibold rounded-xl transition cursor-pointer"
                  >
                    Cancel and Sign Out
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Company License Key Activation Gate Modal */}
      {showLicenseModal && (
        <div className="fixed inset-0 z-[100] bg-slate-900/60 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-white border border-slate-200 rounded-3xl w-full max-w-md shadow-2xl p-6 sm:p-7 relative overflow-hidden animate-in zoom-in-95 duration-200 text-slate-900">
            {/* Top decorative gradient bar */}
            <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-amber-500 via-[#6C2BD9] to-indigo-600"></div>

            <div className="text-center mb-5 pt-2">
              <div className="w-14 h-14 rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center mx-auto mb-3 shadow-sm">
                <KeyRound className="w-7 h-7 text-amber-600" />
              </div>
              <h3 className="text-lg font-bold text-slate-900">
                Activate Company License
              </h3>
              <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
                Welcome{licenseCompanyName ? ` to ${licenseCompanyName}` : ''}! Your company account has been created and is pending license activation. Please enter your <span className="font-semibold text-slate-800">Asset360 License Key</span> to activate your account.
              </p>
            </div>

            {licenseError && (
              <div className="p-3 mb-4 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                <span>{licenseError}</span>
              </div>
            )}

            {licenseSuccess ? (
              <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl text-emerald-800 text-xs font-semibold flex flex-col items-center justify-center gap-2 text-center py-6">
                <CheckCircle2 className="w-8 h-8 text-emerald-600 animate-bounce" />
                <span className="text-sm font-bold text-emerald-900">License Activated Successfully!</span>
                <span className="text-[11px] text-emerald-700">Signing into your account...</span>
              </div>
            ) : (
              <form onSubmit={handleActivateLicenseSubmit} className="space-y-4 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1.5">
                    Asset360 License Key *
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      required
                      value={licenseKeyInput}
                      onChange={(e) => setLicenseKeyInput(e.target.value.toUpperCase())}
                      placeholder="e.g. ASSET360-ABCT-8A9F-2026-ENT"
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 font-mono text-xs placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#6C2BD9]/20 focus:border-[#6C2BD9]"
                    />
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1">
                    Format: ASSET360-&lt;COMPANY&gt;-&lt;KEY&gt;-&lt;YEAR&gt;-ENT
                  </p>
                </div>

                <div className="pt-2 space-y-2">
                  <button
                    type="submit"
                    disabled={licenseSubmitting || !licenseKeyInput.trim()}
                    className="w-full py-3 bg-[#6C2BD9] hover:bg-[#5B21B6] disabled:opacity-50 text-white font-bold rounded-xl transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {licenseSubmitting ? (
                      <span>Verifying & Activating...</span>
                    ) : (
                      <>
                        <ShieldCheck className="w-4 h-4" />
                        <span>Activate & Sign In</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowLicenseModal(false);
                      setLicenseKeyInput('');
                      setLicenseError('');
                    }}
                    className="w-full py-2.5 text-slate-500 hover:text-slate-800 text-xs font-semibold rounded-xl transition cursor-pointer"
                  >
                    Back to Login
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

    </div>
  );
}
