"use client";

import { useState } from "react";
import Link from "next/link";
import { login } from "@/backend/auth/actions";
import AuthTransition, { useAuthTransition } from "@/frontend/components/auth/AuthTransition";
import { signup } from "@/backend/auth/signup";
import { usePortalTheme } from "@/frontend/components/portal/PortalThemeProvider";

type Props = {
  lang: "en" | "es";
  errorCode?: string;
  errorReason?: string;
  registered?: boolean;
};

type Field =
  | "first_name"
  | "last_name"
  | "phone"
  | "email"
  | "password"
  | "confirm_password";

type Values = Record<Field, string>;

type NameField = "first_name" | "last_name";

const PHOTO = "/images/portal/ds-studio-login-scene.png";
const VIDEO = "/videos/portal/ds-studio-login-scene.mp4";

const NAME_RE =
  /^[\p{L}\p{M}]+(?:[ '\u2019-][\p{L}\p{M}]+)*$/u;

const NAME_ALLOWED_RE = /^[\p{L}\p{M} '\u2019-]*$/u;

const PHONE_RE = /^\+?[0-9]{7,15}$/;

const EMAIL_RE =
  /^[A-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Z0-9](?:[A-Z0-9-]*[A-Z0-9])?(?:\.[A-Z0-9](?:[A-Z0-9-]*[A-Z0-9])?)+$/i;

const initialValues: Values = {
  first_name: "",
  last_name: "",
  phone: "",
  email: "",
  password: "",
  confirm_password: "",
};

export default function PortalLoginExperience({
  lang,
  errorCode,
  errorReason,
  registered = false,
}: Props) {
  const es = lang === "es";
  const auth = useAuthTransition("login", lang);
  const [dismissError, setDismissError] = useState(false);
  const messages: Record<string, [string, string]> = {
    invalid: ["Correo o contraseña incorrectos. Si solicitaste un cambio de correo, completa ambas confirmaciones.", "Incorrect email or password. If you requested an email change, complete both confirmations."],
    unverified: ["Verifica tu correo antes de iniciar sesión.", "Verify your email before signing in."],
    rate_limit: ["Demasiados intentos. Espera unos minutos e inténtalo de nuevo.", "Too many attempts. Wait a few minutes and try again."],
    access: ["No se pudo validar el acceso a tu cuenta. Contacta con D/S Studio.", "Your account access could not be verified. Contact D/S Studio."],
    first_name: ["Revisa tu nombre.", "Check your first name."],
    last_name: ["Revisa tu apellido.", "Check your last name."],
    phone: ["Revisa tu teléfono.", "Check your phone number."],
    email: ["Revisa tu correo electrónico.", "Check your email address."],
    password: ["La contraseña no cumple los requisitos.", "The password does not meet the requirements."],
    confirmation: ["Las contraseñas no coinciden.", "Passwords do not match."],
    auth: ["No pudimos completar la operación. Inténtalo de nuevo.", "Unable to complete the request. Try again."],
  };
  const messageKey = auth.error ?? (errorCode === "signup" ? errorReason : errorCode);
  const errorMessage = (messageKey && Object.hasOwn(messages, messageKey) ? messages[messageKey] : messages.auth)[es ? 0 : 1];

  const { theme, toggleTheme, mounted } = usePortalTheme();

  const [mode, setMode] = useState<"login" | "signup">(errorCode === "signup" ? "signup" : "login");

  const [values, setValues] = useState<Values>(initialValues);

  const [touched, setTouched] = useState<
    Partial<Record<Field, boolean>>
  >({});

  const [showPassword, setShowPassword] = useState(false);

  // Independent visibility for confirmation.
  const [showConfirmPassword, setShowConfirmPassword] =
    useState(false);

  // Tracks rejected characters in first and last names.
  const [invalidNameCharacter, setInvalidNameCharacter] =
    useState<Partial<Record<NameField, boolean>>>({});

  const [videoReady, setVideoReady] = useState(false);
  const [activeSlide, setActiveSlide] = useState(0);
  const [pasteBlocked, setPasteBlocked] = useState(false);

  const passwordChecks = [
    values.password.length >= 8 && new TextEncoder().encode(values.password).length <= 72,
    /[A-Z]/.test(values.password),
    /[a-z]/.test(values.password),
    /[0-9]/.test(values.password),
    /[^A-Za-z0-9\s]/.test(values.password),
  ];

  const valid: Record<Field, boolean> = {
    first_name:
      values.first_name.trim().length >= 3 &&
      values.first_name.trim().length <= 80 &&
      NAME_RE.test(values.first_name.trim()),

    last_name:
      values.last_name.trim().length >= 3 &&
      values.last_name.trim().length <= 80 &&
      NAME_RE.test(values.last_name.trim()),

    phone: PHONE_RE.test(values.phone),

    email:
      values.email.length <= 254 &&
      EMAIL_RE.test(values.email.trim()),

    password: passwordChecks.every(Boolean),

    confirm_password:
      values.confirm_password.length > 0 &&
      values.confirm_password === values.password,
  };

  const canSignup = Object.values(valid).every(Boolean);

  const update = (field: Field, value: string) => {
    // Reject invalid name characters as the user types.
    if (field === "first_name" || field === "last_name") {
      const containsInvalidCharacter =
        !NAME_ALLOWED_RE.test(value);

      setInvalidNameCharacter((prev) => ({
        ...prev,
        [field]: containsInvalidCharacter,
      }));

      value = value.replace(
        /[^\p{L}\p{M} '\u2019-]/gu,
        "",
      );
    }

    // Existing phone validation.
    if (field === "phone") {
      value = value.replace(/[^\d+]/g, "");

      value = value.startsWith("+")
        ? "+" + value.slice(1).replace(/\+/g, "")
        : value.replace(/\+/g, "");
    }

    setValues((prev) => ({
      ...prev,
      [field]: value,
    }));

    setTouched((prev) => ({
      ...prev,
      [field]: true,
    }));

    if (field === "confirm_password") {
      setPasteBlocked(false);
    }
  };

  const changeMode = (next: "login" | "signup") => {
    if (auth.busy) return;
    auth.reset();
    setMode(next);
    setDismissError(true);
    setTouched({});
    setPasteBlocked(false);
    setShowPassword(false);
    setShowConfirmPassword(false);
    setInvalidNameCharacter({});
  };

  const fieldClass = (field: Field) =>
    `ds-auth-input ${
      mode === "signup" && touched[field]
        ? valid[field]
          ? "!border-green-500"
          : "!border-red-500"
        : ""
    }`;

  const feedback = (field: Field, message: string) => {
    if (mode !== "signup" || !touched[field]) {
      return null;
    }

    return (
      <p
        aria-live="polite"
        className={`mt-1.5 text-xs ${
          valid[field]
            ? "text-green-600 dark:text-green-400"
            : "text-red-600 dark:text-red-400"
        }`}
      >
        {valid[field]
          ? es
            ? "✓ Válido"
            : "✓ Valid"
          : message}
      </p>
    );
  };

  const slides = es
    ? [
        [
          "Tus proyectos.",
          "En un solo lugar.",
          "Sin complicaciones.",
        ],
        [
          "Diseñamos ideas.",
          "Construimos soluciones.",
          "Creamos futuro.",
        ],
        [
          "Tu visión.",
          "Nuestro trabajo.",
          "Un mismo espacio.",
        ],
      ]
    : [
        [
          "Your projects.",
          "One workspace.",
          "Endless possibilities.",
        ],
        [
          "Designing ideas.",
          "Building solutions.",
          "Creating tomorrow.",
        ],
        [
          "Your vision.",
          "Our craft.",
          "One shared space.",
        ],
      ];

  const input = (
    field: Field,
    label: string,
    placeholder: string,
    type = "text",
  ) => (
    <div>
      <label
        htmlFor={field}
        className="mb-2 block text-sm font-semibold"
      >
        {label}
      </label>

      <input
        id={field}
        name={field}
        type={type}
        required
        maxLength={
          field === "email"
            ? 254
            : field === "phone"
              ? 16
              : 80
        }
        autoComplete={
          field === "first_name"
            ? "given-name"
            : field === "last_name"
              ? "family-name"
              : field === "phone"
                ? "tel"
                : field === "email"
                  ? "email"
                  : "off"
        }
        inputMode={field === "phone" ? "tel" : undefined}
        value={values[field]}
        onChange={(e) => update(field, e.target.value)}
        placeholder={placeholder}
        className={fieldClass(field)}
      />

      {field === "first_name" || field === "last_name" ? (
        invalidNameCharacter[field] ? (
          <p
            role="alert"
            className="mt-1.5 text-xs text-red-600 dark:text-red-400"
          >
            {es
              ? "Este carácter no es válido. Solo se permiten letras y separadores de nombres."
              : "Invalid character. Only letters and name separators are allowed."}
          </p>
        ) : (
          feedback(
            field,
            es
              ? "Mínimo 3 caracteres. Solo letras y separadores de nombres."
              : "At least 3 characters. Letters and name separators only.",
          )
        )
      ) : field === "phone" ? (
        feedback(
          field,
          es
            ? "Introduce entre 7 y 15 números. Puedes usar + al inicio."
            : "Enter 7 to 15 digits. You may use + at the beginning.",
        )
      ) : (
        feedback(
          field,
          es
            ? "Introduce un correo válido, por ejemplo nombre@gmail.com."
            : "Enter a valid email, such as name@gmail.com.",
        )
      )}
    </div>
  );

  return (
    <main className="ds-login relative isolate min-h-dvh overflow-hidden bg-[#080b13] text-white">
      {/* CINEMATIC BACKGROUND */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-10 lg:absolute bg-cover bg-center lg:bg-[position:35%_center]"
        style={{
          backgroundImage: `url("${PHOTO}")`,
        }}
      />

      <video
        aria-hidden="true"
        autoPlay
        muted
        loop
        playsInline
        preload="auto"
        poster={PHOTO}
        onLoadedData={() => setVideoReady(true)}
        className={`pointer-events-none fixed inset-0 -z-10 lg:absolute h-full w-full object-cover transition-opacity duration-700 ${
          videoReady ? "opacity-100" : "opacity-0"
        }`}
      >
        <source src={VIDEO} type="video/mp4" />
      </video>

      <div className="pointer-events-none fixed inset-0 -z-10 lg:absolute bg-gradient-to-r from-[#020713]/80 via-[#030918]/30 to-[#050712]/40" />

      <div className="pointer-events-none fixed inset-0 -z-10 lg:absolute bg-gradient-to-b from-[#020713]/45 via-transparent to-[#020713]/75" />

      <div className="mx-auto flex min-h-dvh w-full max-w-[1900px] flex-col lg:flex-row">
        {/* LEFT PANEL */}
        <section className="flex shrink-0 flex-col justify-between px-4 pb-4 pt-5 sm:px-12 lg:flex-1 lg:min-h-dvh lg:px-[5.5%] lg:pb-16 lg:pt-12">
          <header className="flex flex-wrap items-center justify-between gap-4">
            <Link
              href={`/${lang}`}
              className="inline-flex items-center gap-2 lg:gap-3"
            >
              <span className="flex h-9 w-9 lg:h-12 lg:w-12 items-center justify-center rounded-xl bg-[#101827] text-lg font-bold text-[#60a5fa]">
                D/S
              </span>

              <span className="text-xl lg:text-[25px] font-semibold tracking-tight">
                Studio
                <span className="text-blue-400">.</span>
              </span>
            </Link>

            <div className="flex items-center gap-2 lg:gap-3">
              {/* DARK MODE */}
              <button
                type="button"
                onClick={toggleTheme}
                disabled={!mounted}
                aria-label={
                  es ? "Cambiar apariencia" : "Toggle theme"
                }
                aria-pressed={mounted && theme === "dark"}
                title={
                  es ? "Cambiar apariencia" : "Toggle theme"
                }
                className="flex h-10 w-10 items-center justify-center rounded-full border border-white/30 bg-black/30 backdrop-blur transition hover:bg-white/20"
              >
                {mounted && theme === "dark" ? (
                  <svg
                    width="20"
                    height="20"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                  >
                    <circle cx="12" cy="12" r="4" />
                    <path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
                  </svg>
                ) : (
                  <svg
                    width="20"
                    height="20"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                  >
                    <path d="M20.9 13A9 9 0 0 1 11 3.1 9 9 0 1 0 20.9 13Z" />
                  </svg>
                )}
              </button>

              <Link
                href={`/${lang}`}
                className="text-sm text-blue-200 hover:text-white"
              >
                ← {es ? "Volver al sitio" : "Back to website"}
              </Link>
            </div>
          </header>

          {/* HERO CONTENT */}
          <div className="hidden lg:block mt-14 max-w-[710px]">
            <p className="mb-5 text-xs font-semibold uppercase tracking-[0.28em] text-blue-300">
              D/S Studio · Digital Experiences
            </p>

            <h1
              key={activeSlide}
              className="text-[clamp(2.6rem,4.3vw,5rem)] font-semibold leading-[1.07] tracking-[-0.065em]"
            >
              {slides[activeSlide].map((line, index) => (
                <span
                  key={index}
                  className="block"
                  style={{
                    animation: `ds-rise .8s ${
                      index * 0.13
                    }s both`,
                  }}
                >
                  {line}
                </span>
              ))}
            </h1>

            <p className="mt-6 max-w-[510px] text-base leading-relaxed text-white/85 sm:text-lg">
              {es
                ? "Un espacio diseñado para seguir tus proyectos, revisar documentos y mantener cada detalle conectado."
                : "A dedicated space to follow your projects, review documents, and keep every detail connected."}
            </p>

            {/* SLIDER */}
            <div className="mt-9 flex gap-2.5">
              {slides.map((_, index) => (
                <button
                  key={index}
                  type="button"
                  onClick={() => setActiveSlide(index)}
                  aria-label={`${
                    es ? "Ver mensaje" : "View message"
                  } ${index + 1}`}
                  aria-pressed={activeSlide === index}
                  className={`h-[9px] rounded-full transition-all ${
                    activeSlide === index
                      ? "w-9 bg-blue-600"
                      : "w-[9px] bg-white/55 hover:bg-white"
                  }`}
                />
              ))}
            </div>
          </div>
        </section>

        {/* AUTH PANEL */}
        <section className="flex w-full flex-1 items-center justify-center px-4 py-5 sm:px-8 lg:my-[18px] lg:mr-[18px] lg:w-[min(44.4%,742px)] lg:flex-none lg:shrink-0 lg:rounded-[22px] lg:bg-white lg:px-12 lg:py-12 lg:dark:bg-[#151e2b] text-[#171b24] dark:text-white">
          <div className="w-full max-w-[555px] rounded-[22px] bg-white px-5 py-7 shadow-xl dark:bg-[#151e2b] sm:px-8 lg:rounded-none lg:bg-transparent lg:p-0 lg:shadow-none lg:dark:bg-transparent">
            <p className="mb-4 text-xs font-semibold uppercase tracking-[0.22em] text-blue-600">
              D/S Studio
            </p>

            <h2 className="text-[clamp(2.2rem,3.3vw,3.5rem)] font-semibold leading-tight tracking-[-0.065em]">
              {mode === "login"
                ? es
                  ? "¡Bienvenido de nuevo!"
                  : "Welcome Back!"
                : es
                  ? "Crea tu cuenta"
                  : "Create your account"}
            </h2>

            <p className="mt-3 text-sm leading-relaxed text-slate-500 dark:text-slate-300">
              {mode === "login"
                ? es
                  ? "Inicia sesión para acceder a tu portal D/S Studio."
                  : "Sign in to access your D/S Studio portal."
                : es
                  ? "Regístrate para acceder a los proyectos que D/S Studio te asigne."
                  : "Sign up to access projects assigned to you by D/S Studio."}
            </p>

            {/* LOGIN / SIGNUP TABS */}
            <div className="mt-7 grid grid-cols-2 rounded-xl bg-slate-100 p-1 dark:bg-white/10">
              {(["login", "signup"] as const).map(
                (option) => (
                  <button
                    key={option}
                    type="button"
                    onClick={() => changeMode(option)}
                    disabled={auth.busy}
                    aria-pressed={mode === option}
                    className={`rounded-lg px-3 py-3 text-sm font-semibold transition ${
                      mode === option
                        ? "bg-white text-blue-600 shadow-sm dark:bg-[#263247] dark:text-blue-300"
                        : "text-slate-500 dark:text-slate-300"
                    }`}
                  >
                    {option === "login"
                      ? es
                        ? "Iniciar sesión"
                        : "Sign in"
                      : es
                        ? "Crear cuenta"
                        : "Sign up"}
                  </button>
                ),
              )}
            </div>

            {/* REGISTRATION SUCCESS */}
            {registered && (
              <p
                role="status"
                className="mt-5 rounded-xl bg-green-50 p-4 text-sm text-green-700 dark:bg-green-500/10 dark:text-green-300"
              >
                {es
                  ? "Solicitud recibida. Revisa tu correo para verificar la cuenta."
                  : "Request received. Check your email to verify your account."}
              </p>
            )}

            {/* AUTH FORM */}
            <form
              action={mode === "login" ? login : signup}
              aria-busy={auth.busy}
              onSubmit={(event) => {
                if (mode !== "login") return;
                event.preventDefault();
                if (auth.busy) return;
                const form = new FormData(event.currentTarget);
                setDismissError(true);
                void auth.run(form);
              }}
              className="mt-7 space-y-4"
            >
              <input
                type="hidden"
                name="locale"
                value={lang}
              />

              <fieldset disabled={auth.busy} className="contents">
              {mode === "signup" && (
                <>
                  <div className="grid gap-4 sm:grid-cols-2">
                    {input(
                      "first_name",
                      es ? "Nombre" : "First name",
                      es ? "Tu nombre" : "Your first name",
                    )}

                    {input(
                      "last_name",
                      es ? "Apellido" : "Last name",
                      es ? "Tu apellido" : "Your last name",
                    )}
                  </div>

                  {input(
                    "phone",
                    es
                      ? "Número de teléfono"
                      : "Phone number",
                    "+1 403 555 1234",
                    "tel",
                  )}
                </>
              )}

              {input(
                "email",
                es
                  ? "Correo electrónico"
                  : "Email address",
                "nombre@gmail.com",
                "email",
              )}

              {/* PASSWORD */}
              <div>
                <label
                  htmlFor="password"
                  className="mb-2 block text-sm font-semibold"
                >
                  {es ? "Contraseña" : "Password"}
                </label>

                <div className="relative">
                  <input
                    id="password"
                    name="password"
                    type={
                      showPassword ? "text" : "password"
                    }
                    required
                    minLength={
                      mode === "signup" ? 8 : undefined
                    }
                    autoComplete={
                      mode === "signup"
                        ? "new-password"
                        : "current-password"
                    }
                    value={values.password}
                    onChange={(e) =>
                      update("password", e.target.value)
                    }
                    placeholder={
                      es
                        ? "Ingresa tu contraseña"
                        : "Enter your password"
                    }
                    className={`${
                      mode === "signup"
                        ? fieldClass("password")
                        : "ds-auth-input"
                    } pr-14`}
                  />

                  <button
                    type="button"
                    onClick={() =>
                      setShowPassword((prev) => !prev)
                    }
                    aria-label={
                      showPassword
                        ? es
                          ? "Ocultar contraseña"
                          : "Hide password"
                        : es
                          ? "Mostrar contraseña"
                          : "Show password"
                    }
                    aria-pressed={showPassword}
                    className="absolute inset-y-0 right-4 flex items-center text-slate-500 hover:text-blue-600 dark:text-slate-300"
                  >
                    {showPassword ? (
                      <svg
                        width="22"
                        height="22"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                      >
                        <path d="M3 3l18 18M10.6 5.2A10.5 10.5 0 0 1 12 5c5 0 9 7 9 7a14.5 14.5 0 0 1-3.1 3.6M6.2 6.2C3.9 8 3 12 3 12s4 7 9 7c1.6 0 3.1-.5 4.4-1.3" />
                      </svg>
                    ) : (
                      <svg
                        width="22"
                        height="22"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                      >
                        <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
                        <circle cx="12" cy="12" r="3" />
                      </svg>
                    )}
                  </button>
                </div>

                {/* PASSWORD REQUIREMENTS */}
                {mode === "signup" &&
                  touched.password && (
                    <div
                      className="mt-3 space-y-1"
                      aria-live="polite"
                    >
                      {(es
                        ? [
                            "Mínimo 8 caracteres",
                            "Una mayúscula",
                            "Una minúscula",
                            "Un número",
                            "Un carácter especial",
                          ]
                        : [
                            "At least 8 characters",
                            "One uppercase letter",
                            "One lowercase letter",
                            "One number",
                            "One special character",
                          ]
                      ).map((label, index) => (
                        <p
                          key={label}
                          className={`text-xs ${
                            passwordChecks[index]
                              ? "text-green-600 dark:text-green-400"
                              : "text-red-600 dark:text-red-400"
                          }`}
                        >
                          {passwordChecks[index]
                            ? "✓"
                            : "○"}{" "}
                          {label}
                        </p>
                      ))}
                    </div>
                  )}
              </div>

              {mode === "login" && (
                <div className="flex justify-end">
                  <Link
                    href={`/${lang}/auth/forgot-password`}
                    className="text-sm font-medium text-blue-600 hover:underline dark:text-blue-300"
                  >
                    {es ? "¿Olvidaste tu contraseña?" : "Forgot your password?"}
                  </Link>
                </div>
              )}

              {/* CONFIRM PASSWORD */}
              {mode === "signup" && (
                <div>
                  <label
                    htmlFor="confirm_password"
                    className="mb-2 block text-sm font-semibold"
                  >
                    {es
                      ? "Confirmar contraseña"
                      : "Confirm password"}
                  </label>

                  <div className="relative">
                    <input
                      id="confirm_password"
                      name="confirm_password"
                      type={
                        showConfirmPassword
                          ? "text"
                          : "password"
                      }
                      autoComplete="off"
                      required
                      value={values.confirm_password}
                      onChange={(e) =>
                        update(
                          "confirm_password",
                          e.target.value,
                        )
                      }
                      onPaste={(e) => {
                        e.preventDefault();
                        setPasteBlocked(true);
                        setTouched((prev) => ({
                          ...prev,
                          confirm_password: true,
                        }));
                      }}
                      onDrop={(e) =>
                        e.preventDefault()
                      }
                      placeholder={
                        es
                          ? "Escríbela nuevamente"
                          : "Re-enter your password"
                      }
                      className={`${fieldClass(
                        "confirm_password",
                      )} pr-14`}
                    />

                    {/* INDEPENDENT CONFIRMATION EYE */}
                    <button
                      type="button"
                      onClick={() =>
                        setShowConfirmPassword(
                          (prev) => !prev,
                        )
                      }
                      aria-label={
                        showConfirmPassword
                          ? es
                            ? "Ocultar confirmación"
                            : "Hide confirmation"
                          : es
                            ? "Mostrar confirmación"
                            : "Show confirmation"
                      }
                      aria-pressed={
                        showConfirmPassword
                      }
                      className="absolute inset-y-0 right-4 flex items-center text-slate-500 transition hover:text-blue-600 dark:text-slate-300"
                    >
                      {showConfirmPassword ? (
                        <svg
                          width="22"
                          height="22"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.8"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true"
                        >
                          <path d="M3 3l18 18" />
                          <path d="M10.6 5.2A10.5 10.5 0 0 1 12 5c5 0 9 7 9 7a14.5 14.5 0 0 1-3.1 3.6" />
                          <path d="M6.2 6.2C3.9 8 3 12 3 12s4 7 9 7c1.6 0 3.1-.5 4.4-1.3" />
                        </svg>
                      ) : (
                        <svg
                          width="22"
                          height="22"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.8"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true"
                        >
                          <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
                          <circle
                            cx="12"
                            cy="12"
                            r="3"
                          />
                        </svg>
                      )}
                    </button>
                  </div>

                  {/* PASTE BLOCKED MESSAGE */}
                  {pasteBlocked && (
                    <p
                      role="alert"
                      className="mt-1.5 text-xs text-amber-600 dark:text-amber-400"
                    >
                      {es
                        ? "Por favor, escribe la contraseña manualmente. No se permite pegar."
                        : "Please type the password manually. Pasting is disabled."}
                    </p>
                  )}

                  {/* PASSWORD MATCH */}
                  {touched.confirm_password && (
                    <p
                      aria-live="polite"
                      className={`mt-1.5 text-xs ${
                        valid.confirm_password
                          ? "text-green-600 dark:text-green-400"
                          : "text-red-600 dark:text-red-400"
                      }`}
                    >
                      {valid.confirm_password
                        ? es
                          ? "✓ Las contraseñas coinciden"
                          : "✓ Passwords match"
                        : es
                          ? "Las contraseñas no coinciden."
                          : "Passwords do not match."}
                    </p>
                  )}
                </div>
              )}

              {/* REGISTRATION INFORMATION */}
              {mode === "signup" && (
                <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  {es
                    ? "Debes verificar tu correo. Solo tendrás acceso a los proyectos autorizados por D/S Studio."
                    : "You must verify your email. Only D/S Studio-authorized projects will be accessible."}
                </p>
              )}

              </fieldset>

              {/* AUTH ERROR */}
              {(auth.error || (errorCode && !dismissError)) && (
                <p
                  role="alert"
                  className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-400/30 dark:bg-red-500/10 dark:text-red-300"
                >
                  {errorMessage}
                </p>
              )}

              {/* SUBMIT BUTTON */}
              <button
                type="submit"
                disabled={
                  auth.busy || (mode === "signup" && !canSignup)
                }
                className={`mt-3 flex h-[60px] w-full items-center justify-center rounded-full text-base font-semibold text-white transition-colors duration-300 disabled:cursor-not-allowed ${mode === "login" && auth.phase === "success" ? "bg-emerald-600" : mode === "login" && auth.phase === "error" ? "bg-red-600 hover:bg-red-700" : "bg-blue-600 hover:bg-blue-700"} ${mode === "signup" && !canSignup ? "opacity-50" : ""}`}
              >
                {mode === "login" ? <AuthTransition phase={auth.phase} operation="login" lang={lang} /> : es ? "Crear mi cuenta" : "Create my account"}
              </button>
            </form>

            {/* DIVIDER */}
            <div className="mt-10 flex items-center gap-4">
              <div className="h-px flex-1 bg-slate-200 dark:bg-white/15" />

              <span className="text-xs tracking-widest text-slate-400">
                D/S STUDIO
              </span>

              <div className="h-px flex-1 bg-slate-200 dark:bg-white/15" />
            </div>

            {/* FOOTER */}
            <p className="mt-8 text-center text-sm text-slate-500 dark:text-slate-400">
              {es
                ? "Tu espacio privado para crear juntos."
                : "Your private space to create together."}
            </p>

            {/* LANGUAGE SWITCH */}
            <nav
              aria-label={
                es ? "Idioma" : "Language"
              }
              className="mt-8 flex justify-center gap-5 text-xs text-slate-500 dark:text-slate-400"
            >
              <Link
                href="/es/portal/login"
                aria-current={
                  es ? "page" : undefined
                }
                className={
                  es
                    ? "font-bold text-blue-600"
                    : "hover:text-blue-600"
                }
              >
                ES
              </Link>

              <span>|</span>

              <Link
                href="/en/portal/login"
                aria-current={
                  !es ? "page" : undefined
                }
                className={
                  !es
                    ? "font-bold text-blue-600"
                    : "hover:text-blue-600"
                }
              >
                EN
              </Link>
            </nav>
          </div>
        </section>
      </div>

      {/* GLOBAL STYLES */}
      <style jsx global>{`
        @keyframes ds-rise {
          from {
            opacity: 0;
            transform: translateY(22px);
          }

          to {
            opacity: 1;
            transform: translateY(0);
          }
        }

        .ds-auth-input {
          display: block;
          width: 100%;
          height: 58px;
          border: 1px solid #e2e4e7;
          border-radius: 11px;
          background: #fff;
          padding: 0 18px;
          color: #171b24;
          outline: none;
          transition:
            border-color 0.2s,
            box-shadow 0.2s;
        }

        .ds-auth-input::placeholder {
          color: #95999f;
        }

        .ds-auth-input:focus {
          border-color: #2563eb;
          box-shadow:
            0 0 0 4px rgba(37, 99, 235, 0.10);
        }

        .ds-auth-input.pr-14 {
          padding-right: 56px;
        }

        .dark .ds-auth-input {
          background: #202c3c;
          border-color: #40506a;
          color: #fff;
        }

        .dark .ds-auth-input::placeholder {
          color: #a0aec0;
        }

        @media (max-width: 1023px) {
          .ds-login .ds-auth-input {
            font-size: 16px;
            height: 52px;
          }
        }

        @media (prefers-reduced-motion: reduce) {
          .ds-login *,
          .ds-login *::before,
          .ds-login *::after {
            animation: none !important;
            transition: none !important;
          }

          .ds-login video {
            display: none !important;
          }
        }
      `}</style>
    </main>
  );
}
