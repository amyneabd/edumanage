import { Link, useNavigate } from "react-router-dom";
import { useMutation } from "@tanstack/react-query";
import { useForm, type FieldErrors } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import clsx from "clsx";
import { register } from "../../api/auth";
import { extractErrorMessage } from "../../api/client";
import { Button } from "../../components/Button";
import { ErrorState } from "../../components/Feedback";
import { FieldError } from "../../components/FieldError";
import { Input } from "../../components/Input";
import { Logo } from "../../components/Logo";
import { Switch } from "../../components/Switch";
import { useDocumentTitle } from "../../hooks/useDocumentTitle";
import { registerSchema, type RegisterFormValues } from "../../lib/authSchemas";
import { CLASS_TYPE_LABELS } from "../../lib/labels";
import type { ClassType } from "../../api/types";

const CLASS_TYPES: ClassType[] = ["ANGLAIS", "ALLEMAND", "ITALIEN"];

export function RegisterPage() {
  useDocumentTitle("Créer un compte");
  const navigate = useNavigate();

  const {
    register: registerField,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    mode: "onTouched",
    defaultValues: {
      role: "PUPIL",
      name: "",
      email: "",
      password: "",
      confirmPassword: "",
      requestedType: "ANGLAIS",
      teacherCode: "",
      phone: "",
      parentPhone: "",
      parentAccountsEnabled: true,
    } as RegisterFormValues,
  });

  const role = watch("role");
  const parentAccountsEnabled = watch("parentAccountsEnabled");
  const pupilErrors = errors as FieldErrors<Extract<RegisterFormValues, { role: "PUPIL" }>>;

  const mutation = useMutation({
    mutationFn: (values: RegisterFormValues) =>
      values.role === "PUPIL"
        ? register({ ...values, teacherCode: values.teacherCode.toUpperCase() })
        : register(values),
    onSuccess: async (_, variables) => {
      navigate("/verify-email", { state: { email: variables.email } });
    },
  });

  return (
    <div className="flex min-h-svh">
      <div className="flex w-full flex-col justify-center px-6 py-12 sm:px-12 lg:w-1/2 lg:px-20">
        <div className="mx-auto w-full max-w-sm">
          <Logo className="h-10 w-10" />
          <h1 className="mt-6 text-2xl font-bold text-ink-900">Créez votre compte</h1>
          <p className="mt-1 text-sm text-ink-500">Choisissez le type de compte qui vous convient.</p>

          <div role="radiogroup" aria-label="Type de compte" className="mt-5 grid grid-cols-1 gap-2 sm:grid-cols-3">
            {(["PUPIL", "TEACHER", "PARENT"] as const).map((r) => (
              <button
                key={r}
                type="button"
                role="radio"
                aria-checked={role === r}
                onClick={() => setValue("role", r, { shouldValidate: true })}
                className={clsx(
                  "focus-ring min-h-11 rounded-sm border px-3 py-2.5 text-sm font-medium transition-colors",
                  role === r
                    ? "border-accent-600 bg-accent-50 text-accent-600"
                    : "border-border-strong text-ink-700 hover:bg-canvas"
                )}
              >
                {r === "PUPIL" ? "Élève" : r === "TEACHER" ? "Enseignant" : "Parent"}
              </button>
            ))}
          </div>

          <form className="mt-5 space-y-4" onSubmit={handleSubmit((values) => mutation.mutate(values))} noValidate>
            <div>
              <label htmlFor="register-name" className="text-sm font-medium text-ink-700">
                Nom complet <span className="text-danger-600" aria-hidden="true">*</span>
              </label>
              <Input
                id="register-name"
                required
                aria-required="true"
                invalid={Boolean(errors.name)}
                aria-describedby={errors.name ? "register-name-error" : undefined}
                {...registerField("name")}
              />
              <FieldError id="register-name-error" message={errors.name?.message} />
            </div>
            <div>
              <label htmlFor="register-email" className="text-sm font-medium text-ink-700">
                E-mail <span className="text-danger-600" aria-hidden="true">*</span>
              </label>
              <Input
                id="register-email"
                type="email"
                required
                aria-required="true"
                invalid={Boolean(errors.email)}
                aria-describedby={errors.email ? "register-email-error" : undefined}
                {...registerField("email")}
              />
              <FieldError id="register-email-error" message={errors.email?.message} />
            </div>
            <div>
              <label htmlFor="register-password" className="text-sm font-medium text-ink-700">
                Mot de passe <span className="text-danger-600" aria-hidden="true">*</span>
              </label>
              <Input
                id="register-password"
                type="password"
                required
                aria-required="true"
                invalid={Boolean(errors.password)}
                aria-describedby={errors.password ? "register-password-error" : undefined}
                {...registerField("password")}
              />
              <FieldError id="register-password-error" message={errors.password?.message} />
            </div>
            <div>
              <label htmlFor="register-confirm-password" className="text-sm font-medium text-ink-700">
                Confirmer le mot de passe <span className="text-danger-600" aria-hidden="true">*</span>
              </label>
              <Input
                id="register-confirm-password"
                type="password"
                required
                aria-required="true"
                invalid={Boolean(errors.confirmPassword)}
                aria-describedby={errors.confirmPassword ? "register-confirm-password-error" : undefined}
                {...registerField("confirmPassword")}
              />
              <FieldError id="register-confirm-password-error" message={errors.confirmPassword?.message} />
            </div>

            {role === "TEACHER" && (
              <div className="rounded-sm border border-border-strong p-4">
                <Switch
                  checked={parentAccountsEnabled}
                  onChange={(checked) => setValue("parentAccountsEnabled", checked)}
                  label="Activer les comptes parents"
                  description="Les parents peuvent suivre les présences, notes et paiements de leur enfant. Vous pourrez changer d'avis dans vos paramètres."
                />
              </div>
            )}

            {role === "PUPIL" && (
              <>
                <div>
                  <label htmlFor="register-class-type" className="text-sm font-medium text-ink-700">
                    Langue
                  </label>
                  <select
                    id="register-class-type"
                    {...registerField("requestedType")}
                    className="focus-ring mt-1 w-full rounded-sm border border-border-strong bg-surface px-3 py-3 text-sm text-ink-900"
                  >
                    {CLASS_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {CLASS_TYPE_LABELS[t]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="register-teacher-code" className="text-sm font-medium text-ink-700">
                    Identifiant enseignant <span className="text-danger-600" aria-hidden="true">*</span>
                  </label>
                  <Input
                    id="register-teacher-code"
                    placeholder="ex. PFBV9U"
                    required
                    aria-required="true"
                    invalid={Boolean(pupilErrors.teacherCode)}
                    aria-describedby={pupilErrors.teacherCode ? "register-teacher-code-error register-teacher-code-hint" : "register-teacher-code-hint"}
                    {...registerField("teacherCode")}
                    className="font-mono uppercase tracking-wider"
                  />
                  <p id="register-teacher-code-hint" className="mt-1 text-xs text-ink-400">
                    Demandez à votre enseignant son identifiant enseignant.
                  </p>
                  <FieldError id="register-teacher-code-error" message={pupilErrors.teacherCode?.message} />
                </div>
                <div>
                  <label htmlFor="register-phone" className="text-sm font-medium text-ink-700">
                    Numéro de téléphone <span className="text-danger-600" aria-hidden="true">*</span>
                  </label>
                  <Input
                    id="register-phone"
                    type="tel"
                    required
                    aria-required="true"
                    invalid={Boolean(pupilErrors.phone)}
                    aria-describedby={pupilErrors.phone ? "register-phone-error" : undefined}
                    {...registerField("phone")}
                  />
                  <FieldError id="register-phone-error" message={pupilErrors.phone?.message} />
                </div>
                <div>
                  <label htmlFor="register-parent-phone" className="text-sm font-medium text-ink-700">
                    Numéro de téléphone du parent <span className="text-danger-600" aria-hidden="true">*</span>
                  </label>
                  <Input
                    id="register-parent-phone"
                    type="tel"
                    required
                    aria-required="true"
                    invalid={Boolean(pupilErrors.parentPhone)}
                    aria-describedby={pupilErrors.parentPhone ? "register-parent-phone-error" : undefined}
                    {...registerField("parentPhone")}
                  />
                  <FieldError id="register-parent-phone-error" message={pupilErrors.parentPhone?.message} />
                </div>
              </>
            )}

            {mutation.isError && <ErrorState message={extractErrorMessage(mutation.error)} />}

            <Button type="submit" className="w-full" disabled={mutation.isPending}>
              {mutation.isPending ? "Création du compte…" : "Créer un compte"}
            </Button>
          </form>

          <p className="mt-6 text-center text-sm text-ink-500">
            Vous avez déjà un compte ?{" "}
            <Link to="/login" className="focus-ring rounded-sm font-medium text-accent-600 hover:text-accent-700">
              Se connecter
            </Link>
          </p>
        </div>
      </div>
      <div className="hidden bg-navy lg:block lg:w-1/2" aria-hidden="true" />
    </div>
  );
}
