"use client"

import { useActionState } from "react"
import Image from "next/image"
import { LogInIcon } from "lucide-react"

import { login, type LoginState } from "@/lib/auth/actions"
import { useLang } from "@/components/LangProvider"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { brand } from "@/lib/brand"

const initialState: LoginState = { error: null, email: "" }

// Formulario de acceso. No hay registro: las cuentas las da de alta un administrador.
export function LoginForm({ next }: { next?: string }) {
  const { t } = useLang()
  const [state, action, pending] = useActionState(login, initialState)
  const errorId = "login-error"

  return (
    <Card className="w-full max-w-sm">
      <CardHeader className="items-center text-center">
        <Image
          src={brand.logo.light}
          alt={brand.name}
          width={48}
          height={48}
          unoptimized
          className="size-12 object-contain dark:hidden"
        />
        <Image
          src={brand.logo.dark}
          alt={brand.name}
          width={48}
          height={48}
          unoptimized
          className="hidden size-12 object-contain dark:block"
        />
        <CardTitle className="text-xl">{t("auth.title", { brand: brand.name })}</CardTitle>
        <CardDescription>{t("auth.description")}</CardDescription>
      </CardHeader>
      <CardContent>
        <form action={action} className="space-y-6" noValidate>
          {next && <input type="hidden" name="next" value={next} />}
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="email">{t("auth.email")}</FieldLabel>
              <Input
                id="email"
                name="email"
                type="email"
                // El email se conserva tras un error: React vacía el formulario al terminar la acción.
                defaultValue={state.email}
                key={state.email}
                autoComplete="username"
                autoFocus
                required
                spellCheck={false}
                aria-invalid={state.error !== null}
                aria-describedby={state.error ? errorId : undefined}
                placeholder={t("auth.email_placeholder")}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="password">{t("auth.password")}</FieldLabel>
              <Input
                id="password"
                name="password"
                type="password"
                autoComplete="current-password"
                required
                aria-invalid={state.error !== null}
                aria-describedby={state.error ? errorId : undefined}
              />
            </Field>
            {state.error && (
              <FieldError id={errorId} role="alert">
                {t(`auth.errors.${state.error}`, state.params)}
              </FieldError>
            )}
          </FieldGroup>
          <Button type="submit" className="w-full" disabled={pending}>
            <LogInIcon />
            {pending ? t("auth.submitting") : t("auth.submit")}
          </Button>
          <p className="text-center text-xs text-muted-foreground">{t("auth.no_signup")}</p>
        </form>
      </CardContent>
    </Card>
  )
}
