import { Suspense } from "react"
import type { Metadata } from "next"

import { LoginForm } from "@/components/auth/login-form"

export const metadata: Metadata = { title: "Login", robots: { index: false } }

async function LoginView({ searchParams }: { searchParams: PageProps<"/login">["searchParams"] }) {
  const { next } = await searchParams
  // La acción vuelve a validar el destino: aquí solo se reenvía.
  return <LoginForm next={typeof next === "string" ? next : undefined} />
}

export default function LoginPage(props: PageProps<"/login">) {
  return (
    <Suspense fallback={null}>
      <LoginView searchParams={props.searchParams} />
    </Suspense>
  )
}
