import type { Metadata } from "next";
import { Geist, Geist_Mono, Inter } from "next/font/google";
import "./globals.css";
import { cn } from "@/lib/utils";
import { Suspense } from "react";
import { AppShell } from "@/components/app/app-shell";
import { UserMenu } from "@/components/auth/user-menu";
import { VersionInfo } from "@/components/app/version-info";
import { ChatStoreProvider } from "@/lib/chat-store";
import { TooltipProvider } from "@/components/ui/tooltip";
import { LangProvider } from "@/components/LangProvider";
import { ThemeProvider, themeInitScript } from "@/components/ThemeProvider";
import { Toaster } from "@/components/ui/sonner";
import { brand } from "@/lib/brand";
const inter = Inter({ subsets: ["latin"], variable: "--font-sans" });

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: { default: brand.name, template: `%s · ${brand.name}` },
  description: brand.description,
  applicationName: brand.name,
  icons: { icon: brand.icon, apple: brand.icon },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="es"
      suppressHydrationWarning
      className={cn(
        "h-full antialiased font-sans",
        geistSans.variable,
        geistMono.variable,
        inter.variable,
      )}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="flex h-svh min-h-0 overflow-hidden">
        <LangProvider>
          <ThemeProvider>
            <ChatStoreProvider>
              <TooltipProvider>
                <AppShell
                  footer={
                    <>
                      <Suspense fallback={null}>
                        <VersionInfo />
                      </Suspense>
                      <Suspense fallback={null}>
                        <UserMenu />
                      </Suspense>
                    </>
                  }
                >
                  {children}
                </AppShell>
              </TooltipProvider>
            </ChatStoreProvider>
            <Toaster position="bottom-right" richColors closeButton />
          </ThemeProvider>
        </LangProvider>
      </body>
    </html>
  );
}
