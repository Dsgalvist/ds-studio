"use client";

import {
  useRef,
  useState,
  useTransition,
} from "react";

import type {
  FormEvent,
  ReactNode,
} from "react";

import CommunicationPreferences, { type CommunicationSettings } from "./CommunicationPreferences";

import { useRouter } from "next/navigation";

import {
  UserRound,
  Mail,
  Phone,
  MapPin,
  Camera,
  ShieldCheck,
  LockKeyhole,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  Trash2,
  CalendarDays,
  LoaderCircle,
  Save,
} from "lucide-react";

import {
  updateProfile,
  uploadProfileAvatar,
  removeProfileAvatar,
  updateProfileEmail,
  updateProfilePassword,
} from "./actions";

import type {
  ProfileLanguage,
  ProfileResult,
} from "./actions";

type Profile = {
  full_name: string;
  phone: string;
  address: string;
  city: string;
  role: "admin" | "client";
  hasAvatar: boolean;
  created_at: string;
};

type Props = {
  lang: ProfileLanguage;
  communication: CommunicationSettings;
  accountEmail: string;
  avatarUrl: string | null;
  avatarError: boolean;
  profile: Profile;
};

type Tab =
  | "personal"
  | "account"
  | "security"
  | "communication";

type Operation =
  | "profile"
  | "avatar"
  | "remove_avatar"
  | "email"
  | "password";

type ProfileAction = (
  form: FormData,
) => Promise<ProfileResult>;

const panel =
  "min-w-0 rounded-[22px] border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-[#111820] sm:p-7";

const inputClass =
  "w-full min-w-0 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-violet-500 focus:ring-2 focus:ring-violet-500/10 disabled:opacity-50 dark:border-white/10 dark:bg-[#0B1018] dark:text-white";

const primaryButton =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-violet-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-violet-700 disabled:cursor-not-allowed disabled:opacity-50";

const secondaryButton =
  "inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-medium transition hover:bg-slate-100 disabled:opacity-50 dark:border-white/10 dark:hover:bg-white/5";

function initials(name: string) {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) =>
        part.charAt(0).toUpperCase(),
      )
      .join("") || "U"
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <label className="block min-w-0">
      <span className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">
        {label}
      </span>

      {children}
    </label>
  );
}

function PasswordField({
  label,
  name,
  disabled,
  lang,
  autoComplete,
}: {
  label: string;
  name: string;
  disabled: boolean;
  lang: ProfileLanguage;
  autoComplete:
    | "current-password"
    | "new-password";
}) {
  const [visible, setVisible] =
    useState(false);

  const es = lang === "es";

  return (
    <div>
      <label
        htmlFor={name}
        className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300"
      >
        {label}
      </label>

      <div className="relative">
        <input
          id={name}
          name={name}
          type={
            visible ? "text" : "password"
          }
          required
          disabled={disabled}
          maxLength={
            autoComplete === "new-password"
              ? 72
              : 1024
          }
          autoComplete={autoComplete}
          className={`${inputClass} pr-12`}
        />

        <button
          type="button"
          disabled={disabled}
          onClick={() =>
            setVisible(!visible)
          }
          aria-label={
            visible
              ? es
                ? "Ocultar contraseña"
                : "Hide password"
              : es
                ? "Mostrar contraseña"
                : "Show password"
          }
          aria-pressed={visible}
          className="absolute inset-y-0 right-0 flex w-12 items-center justify-center text-slate-500 transition hover:text-violet-600"
        >
          {visible ? (
            <EyeOff size={18} />
          ) : (
            <Eye size={18} />
          )}
        </button>
      </div>
    </div>
  );
}

export default function ProfileForm({
  lang,
  communication,
  accountEmail,
  avatarUrl,
  avatarError,
  profile,
}: Props) {
  const router = useRouter();

  const es = lang === "es";

  const t = (
    spanish: string,
    english: string,
  ) => (es ? spanish : english);

  const [tab, setTab] =
    useState<Tab>("personal");

  const [operation, setOperation] =
    useState<Operation | null>(null);

  const [message, setMessage] =
    useState<ProfileResult | null>(null);

  const [failedAvatarUrl, setFailedAvatarUrl] =
    useState<string | null>(null);

  const [pending, startTransition] =
    useTransition();

  const busyRef = useRef(false);

  const fileRef =
    useRef<HTMLInputElement>(null);

  const tabs = [
    {
      id: "personal",
      label: t(
        "Información personal",
        "Personal information",
      ),
      icon: UserRound,
    },
    {
      id: "account",
      label: t(
        "Mi cuenta",
        "My account",
      ),
      icon: Mail,
    },
    {
      id: "security",
      label: t(
        "Seguridad",
        "Security",
      ),
      icon: ShieldCheck,
    },
    { id: "communication", label: t("Comunicación", "Communication"), icon: Mail },
  ] as const;

  function execute(
    action: ProfileAction,
    form: FormData,
    currentOperation: Operation,
    onSuccess?: () => void,
  ) {
    if (busyRef.current) return;

    busyRef.current = true;

    form.set("lang", lang);
    if (currentOperation === "email") {
      form.set("email", String(form.get("new_email") ?? ""));
      form.delete("new_email");
    }

    setOperation(currentOperation);
    setMessage(null);

    startTransition(async () => {
      try {
        const response = await action(form);

        setMessage(response);

        if (response.ok) {
          onSuccess?.();

          router.refresh();
        }
      } catch {
        setMessage({
          ok: false,
          message: t(
            "No se pudo completar la operación.",
            "Unable to complete the operation.",
          ),
        });
      } finally {
        busyRef.current = false;
        setOperation(null);
      }
    });
  }

  function submit(
    event: FormEvent<HTMLFormElement>,
    action: ProfileAction,
    currentOperation: Operation,
    resetOnSuccess = false,
  ) {
    event.preventDefault();

    const element = event.currentTarget;

    execute(
      action,
      new FormData(element),
      currentOperation,
      resetOnSuccess
        ? () => element.reset()
        : undefined,
    );
  }

  function uploadAvatar(
    file: File | undefined,
  ) {
    if (!file) return;

    const allowed = [
      "image/jpeg",
      "image/png",
      "image/webp",
    ];

    if (
      !allowed.includes(file.type) ||
      file.size === 0 ||
      file.size > 2 * 1024 * 1024
    ) {
      setMessage({
        ok: false,
        message: t(
          "Selecciona una imagen JPEG, PNG o WebP de máximo 2 MB.",
          "Select a JPEG, PNG or WebP image no larger than 2 MB.",
        ),
      });

      return;
    }

    const form = new FormData();

    form.set("avatar", file);

    execute(
      uploadProfileAvatar,
      form,
      "avatar",
    );
  }

  function removeAvatar() {
    const confirmed = window.confirm(
      t(
        "¿Quieres retirar tu foto de perfil?",
        "Do you want to remove your profile photo?",
      ),
    );

    if (!confirmed) return;

    execute(
      removeProfileAvatar,
      new FormData(),
      "remove_avatar",
    );
  }

  const roleLabel =
    profile.role === "admin"
      ? t(
          "Administrador",
          "Administrator",
        )
      : t("Cliente", "Client");

  const showAvatar =
    avatarUrl &&
    failedAvatarUrl !== avatarUrl;

  return (
    <div className="grid min-w-0 gap-6 xl:grid-cols-[minmax(250px,300px)_minmax(0,1fr)]">
      {/* PROFILE SIDEBAR */}

      <aside className="min-w-0 space-y-5">
        <section className={panel}>
          <div className="flex flex-col items-center text-center">
            <div className="relative">
              <div className="flex h-28 w-28 items-center justify-center overflow-hidden rounded-full border-4 border-white bg-violet-500/10 text-3xl font-bold text-violet-600 shadow-md dark:border-[#111820] dark:text-violet-300">
                {showAvatar ? (
                  // Signed URLs are temporary
                  // and should not be optimized
                  // through a shared image cache.
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={avatarUrl}
                    alt={profile.full_name}
                    className="h-full w-full object-cover"
                    onError={() =>
                      setFailedAvatarUrl(
                        avatarUrl,
                      )
                    }
                  />
                ) : (
                  initials(
                    profile.full_name,
                  )
                )}
              </div>

              <button
                type="button"
                disabled={pending}
                onClick={() =>
                  fileRef.current?.click()
                }
                aria-label={t(
                  "Cambiar foto",
                  "Change photo",
                )}
                className="absolute bottom-0 right-0 flex h-9 w-9 items-center justify-center rounded-full border-2 border-white bg-violet-600 text-white shadow-md transition hover:bg-violet-700 disabled:opacity-50 dark:border-[#111820]"
              >
                {operation === "avatar" ? (
                  <LoaderCircle
                    size={16}
                    className="animate-spin"
                  />
                ) : (
                  <Camera size={16} />
                )}
              </button>

              <input
                ref={fileRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                disabled={pending}
                className="hidden"
                onChange={(event) => {
                  const file =
                    event.target.files?.[0];

                  event.target.value = "";

                  uploadAvatar(file);
                }}
              />
            </div>

            <h2 className="mt-4 max-w-full break-words text-lg font-bold">
              {profile.full_name}
            </h2>

            <p className="mt-1 max-w-full break-all text-xs text-slate-500 dark:text-slate-400">
              {accountEmail}
            </p>

            <span className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-violet-500/10 px-3 py-1.5 text-xs font-semibold text-violet-700 dark:text-violet-300">
              <ShieldCheck size={14} />

              {roleLabel}
            </span>

            <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
              {t("JPEG, PNG, WebP · Máx. 2 MB", "JPEG, PNG, WebP · Max. 2 MB")}
            </p>

            {profile.hasAvatar && (
              <button
                type="button"
                disabled={pending}
                onClick={removeAvatar}
                className="mt-3 inline-flex items-center gap-2 text-xs font-medium text-rose-600 transition hover:text-rose-700 disabled:opacity-50 dark:text-rose-400"
              >
                <Trash2 size={14} />

                {operation === "remove_avatar"
                  ? t(
                      "Retirando...",
                      "Removing...",
                    )
                  : t(
                      "Retirar foto",
                      "Remove photo",
                    )}
              </button>
            )}

            {(
              avatarError ||
              (
                avatarUrl &&
                failedAvatarUrl === avatarUrl
              )
            ) && (
              <p className="mt-3 text-xs text-amber-600 dark:text-amber-400">
                {t(
                  "La foto no está disponible. Puedes actualizarla.",
                  "Your photo is unavailable. You can update it.",
                )}
              </p>
            )}
          </div>

          <div className="mt-6 space-y-4 border-t border-slate-100 pt-5 dark:border-white/10">
            <div className="flex items-start gap-3">
              <CalendarDays
                size={17}
                className="mt-0.5 shrink-0 text-slate-400"
              />

              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {t(
                    "Miembro desde",
                    "Member since",
                  )}
                </p>

                <p className="mt-1 text-sm font-medium">
                  {new Date(
                    profile.created_at,
                  ).toLocaleDateString(
                    es ? "es-CO" : "en-CA",
                    {
                      month: "long",
                      year: "numeric",
                      timeZone: "UTC",
                    },
                  )}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <ShieldCheck
                size={17}
                className="mt-0.5 shrink-0 text-emerald-500"
              />

              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {t(
                    "Estado de cuenta",
                    "Account status",
                  )}
                </p>

                <p className="mt-1 text-sm font-medium text-emerald-600 dark:text-emerald-400">
                  {t(
                    "Verificada",
                    "Verified",
                  )}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* NAVIGATION */}

        <nav
          aria-label={t(
            "Configuración del perfil",
            "Profile settings",
          )}
          className={`${panel} space-y-2 !p-3`}
        >
          {tabs.map((item) => {
            const Icon = item.icon;

            return (
              <button
                key={item.id}
                type="button"
                disabled={pending}
                aria-pressed={
                  tab === item.id
                }
                onClick={() => {
                  setTab(item.id);
                  setMessage(null);
                }}
                className={`flex w-full items-center gap-3 rounded-xl px-4 py-3 text-left text-sm font-medium transition disabled:opacity-50 ${
                  tab === item.id
                    ? "bg-violet-500/10 text-violet-700 dark:text-violet-300"
                    : "text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-white/5"
                }`}
              >
                <Icon
                  size={18}
                  className="shrink-0"
                />

                {item.label}
              </button>
            );
          })}
        </nav>
      </aside>

      {/* MAIN CONTENT */}

      <div className="min-w-0 space-y-5">
        {message && (
          <div
            role={
              message.ok
                ? "status"
                : "alert"
            }
            className={`flex items-start gap-3 rounded-xl border p-4 text-sm ${
              message.ok
                ? "border-emerald-500/20 bg-emerald-500/5 text-emerald-700 dark:text-emerald-300"
                : "border-rose-500/20 bg-rose-500/5 text-rose-700 dark:text-rose-300"
            }`}
          >
            {message.ok ? (
              <CheckCircle2
                size={19}
                className="shrink-0"
              />
            ) : (
              <AlertCircle
                size={19}
                className="shrink-0"
              />
            )}

            <p>{message.message}</p>
          </div>
        )}

        {/* PERSONAL INFORMATION */}

        {tab === "personal" && (
          <section className={panel}>
            <header className="flex items-start gap-4">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-violet-500/10 text-violet-600 dark:text-violet-300">
                <UserRound size={21} />
              </div>

              <div>
                <h2 className="text-xl font-bold">
                  {t(
                    "Información personal",
                    "Personal information",
                  )}
                </h2>

                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  {t(
                    "Actualiza tus datos personales y de contacto.",
                    "Update your personal and contact information.",
                  )}
                </p>
              </div>
            </header>

            <form
              onSubmit={(event) =>
                submit(
                  event,
                  updateProfile,
                  "profile",
                )
              }
              className="mt-7 space-y-6"
            >
              <Field
                label={t(
                  "Nombre completo",
                  "Full name",
                )}
              >
                <input
                  name="full_name"
                  required
                  minLength={2}
                  maxLength={200}
                  disabled={pending}
                  autoComplete="name"
                  defaultValue={
                    profile.full_name
                  }
                  className={inputClass}
                />
              </Field>

              <div className="grid gap-5 sm:grid-cols-2">
                <Field
                  label={t(
                    "Teléfono",
                    "Phone number",
                  )}
                >
                  <div className="relative">
                    <Phone
                      size={17}
                      className="pointer-events-none absolute left-3.5 top-3.5 text-slate-400"
                    />

                    <input
                      name="phone"
                      type="tel"
                      maxLength={50}
                      disabled={pending}
                      autoComplete="tel"
                      defaultValue={
                        profile.phone
                      }
                      placeholder="+1..."
                      className={`${inputClass} pl-11`}
                    />
                  </div>
                </Field>

                <Field
                  label={t(
                    "Ciudad",
                    "City",
                  )}
                >
                  <div className="relative">
                    <MapPin
                      size={17}
                      className="pointer-events-none absolute left-3.5 top-3.5 text-slate-400"
                    />

                    <input
                      name="city"
                      maxLength={150}
                      disabled={pending}
                      autoComplete="address-level2"
                      defaultValue={
                        profile.city
                      }
                      className={`${inputClass} pl-11`}
                    />
                  </div>
                </Field>
              </div>

              <Field
                label={t(
                  "Dirección",
                  "Address",
                )}
              >
                <input
                  name="address"
                  maxLength={500}
                  disabled={pending}
                  autoComplete="street-address"
                  defaultValue={
                    profile.address
                  }
                  className={inputClass}
                />
              </Field>

              <footer className="flex flex-wrap justify-end gap-3 border-t border-slate-100 pt-5 dark:border-white/10">
                <button
                  type="reset"
                  disabled={pending}
                  className={secondaryButton}
                >
                  {t(
                    "Restablecer",
                    "Reset",
                  )}
                </button>

                <button
                  type="submit"
                  disabled={pending}
                  className={primaryButton}
                >
                  {operation === "profile" ? (
                    <LoaderCircle
                      size={17}
                      className="animate-spin"
                    />
                  ) : (
                    <Save size={17} />
                  )}

                  {operation === "profile"
                    ? t(
                        "Guardando...",
                        "Saving...",
                      )
                    : t(
                        "Guardar cambios",
                        "Save changes",
                      )}
                </button>
              </footer>
            </form>
          </section>
        )}

        {/* ACCOUNT INFORMATION */}

        {tab === "account" && (
          <>
            <section className={panel}>
              <header className="flex items-start gap-4">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-300">
                  <Mail size={21} />
                </div>

                <div>
                  <h2 className="text-xl font-bold">
                    {t(
                      "Información de cuenta",
                      "Account information",
                    )}
                  </h2>

                  <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                    {t(
                      "Consulta el correo y los permisos de tu cuenta.",
                      "Review your account email and permissions.",
                    )}
                  </p>
                </div>
              </header>

              <div className="mt-6 grid gap-5 sm:grid-cols-2">
                <Field
                  label={t(
                    "Correo actual",
                    "Current email",
                  )}
                >
                  <div className="relative">
                    <input
                      type="email"
                      readOnly
                      value={accountEmail}
                      className="w-full min-w-0 cursor-default rounded-xl border border-slate-200 bg-slate-100 px-4 py-3 pr-11 text-sm text-slate-600 dark:border-white/10 dark:bg-white/10 dark:text-slate-300"
                    />
                    <LockKeyhole size={16} aria-hidden="true" className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-slate-400" />
                  </div>
                </Field>

                <Field
                  label={t(
                    "Rol de usuario",
                    "User role",
                  )}
                >
                  <div className="relative">
                    <input
                      readOnly
                      value={roleLabel}
                      className="w-full min-w-0 cursor-default rounded-xl border border-slate-200 bg-slate-100 px-4 py-3 pr-11 text-sm text-slate-600 dark:border-white/10 dark:bg-white/10 dark:text-slate-300"
                    />
                    <LockKeyhole size={16} aria-hidden="true" className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-slate-400" />
                  </div>
                </Field>
              </div>

              <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
                {t(
                  "El rol y los permisos de acceso no pueden modificarse desde tu perfil.",
                  "Your role and access permissions cannot be changed from your profile.",
                )}
              </p>
            </section>

            <section className={panel}>
              <h2 className="text-lg font-bold">
                {t(
                  "Cambiar correo electrónico",
                  "Change email address",
                )}
              </h2>

              <p className="mt-2 text-sm leading-6 text-slate-500 dark:text-slate-400">
                {t(
                  "Debes confirmar el cambio desde tu correo actual y el nuevo. Sigue usando tu correo actual hasta completar ambas confirmaciones.",
                  "Confirm the change through your current and new email addresses. Keep using your current email until both confirmations are complete.",
                )}
              </p>

              <form
                onSubmit={(event) =>
                  submit(
                    event,
                    updateProfileEmail,
                    "email",
                    true,
                  )
                }
                autoComplete="off"
                className="mt-6 space-y-5"
              >
                <Field
                  label={t(
                    "Nuevo correo",
                    "New email",
                  )}
                >
                  <input
                    name="new_email"
                    type="email"
                    required
                    maxLength={254}
                    disabled={pending}
                    autoComplete="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    className={inputClass}
                  />
                </Field>

                <PasswordField
                  label={t(
                    "Contraseña actual",
                    "Current password",
                  )}
                  name="current_password"
                  autoComplete="current-password"
                  disabled={pending}
                  lang={lang}
                />

                <div className="flex justify-end border-t border-slate-100 pt-5 dark:border-white/10">
                  <button
                    type="submit"
                    disabled={pending}
                    className={primaryButton}
                  >
                    {operation === "email" && (
                      <LoaderCircle
                        size={17}
                        className="animate-spin"
                      />
                    )}

                    {operation === "email"
                      ? t(
                          "Procesando...",
                          "Processing...",
                        )
                      : t(
                          "Solicitar cambio",
                          "Request change",
                        )}
                  </button>
                </div>
              </form>
            </section>
          </>
        )}

        {/* SECURITY */}

        {tab === "communication" && <CommunicationPreferences lang={lang} initial={communication} />}
        {tab === "security" && (
          <section className={panel}>
            <header className="flex items-start gap-4">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-300">
                <LockKeyhole size={21} />
              </div>

              <div>
                <h2 className="text-xl font-bold">
                  {t(
                    "Cambiar contraseña",
                    "Change password",
                  )}
                </h2>

                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  {t(
                    "Mantén protegida tu cuenta de D/S Studio.",
                    "Keep your D/S Studio account secure.",
                  )}
                </p>
              </div>
            </header>

            <form
              onSubmit={(event) =>
                submit(
                  event,
                  updateProfilePassword,
                  "password",
                  true,
                )
              }
              className="mt-7 space-y-5"
            >
              <PasswordField
                label={t(
                  "Contraseña actual",
                  "Current password",
                )}
                name="current_password"
                autoComplete="current-password"
                disabled={pending}
                lang={lang}
              />

              <PasswordField
                label={t(
                  "Nueva contraseña",
                  "New password",
                )}
                name="password"
                autoComplete="new-password"
                disabled={pending}
                lang={lang}
              />

              <PasswordField
                label={t(
                  "Confirmar contraseña",
                  "Confirm password",
                )}
                name="confirm_password"
                autoComplete="new-password"
                disabled={pending}
                lang={lang}
              />

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-white/10 dark:bg-white/5">
                <p className="text-sm font-semibold">
                  {t(
                    "Requisitos de contraseña",
                    "Password requirements",
                  )}
                </p>

                <ul className="mt-3 space-y-2 text-xs text-slate-500 dark:text-slate-400">
                  {[
                    t(
                      "Mínimo 8 caracteres.",
                      "At least 8 characters.",
                    ),
                    t(
                      "Una letra mayúscula.",
                      "One uppercase letter.",
                    ),
                    t(
                      "Una letra minúscula.",
                      "One lowercase letter.",
                    ),
                    t(
                      "Un número.",
                      "One number.",
                    ),
                    t(
                      "Un carácter especial.",
                      "One special character.",
                    ),
                  ].map((requirement) => (
                    <li
                      key={requirement}
                      className="flex items-center gap-2"
                    >
                      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-violet-500" />

                      {requirement}
                    </li>
                  ))}
                </ul>
              </div>

              <footer className="flex justify-end border-t border-slate-100 pt-5 dark:border-white/10">
                <button
                  type="submit"
                  disabled={pending}
                  className={primaryButton}
                >
                  {operation === "password" ? (
                    <LoaderCircle
                      size={17}
                      className="animate-spin"
                    />
                  ) : (
                    <LockKeyhole size={17} />
                  )}

                  {operation === "password"
                    ? t(
                        "Actualizando...",
                        "Updating...",
                      )
                    : t(
                        "Actualizar contraseña",
                        "Update password",
                      )}
                </button>
              </footer>
            </form>
          </section>
        )}
      </div>
    </div>
  );
}
