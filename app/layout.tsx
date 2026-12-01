import type { Metadata } from "next";
import { Geist, Geist_Mono, Inter } from "next/font/google";
import "./globals.css";
import { cn } from "@/lib/utils";
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/app/app-sidebar";
import { ChatStoreProvider } from "@/lib/chat-store";
import { TooltipProvider } from "@/components/ui/tooltip";
import { LangProvider } from "@/components/LangProvider";
import { ThemeProvider, themeInitScript } from "@/components/ThemeProvider";
import { Preferences } from "@/components/app/preferences";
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
                <SidebarProvider className="h-full min-h-0 overflow-hidden">
                  <AppSidebar />
                  <SidebarInset className="min-h-0 overflow-hidden">
                    <header className="flex h-12 shrink-0 items-center justify-between gap-2 border-b px-3">
                      <SidebarTrigger />
                      <span className="text-sm font-medium"></span>                      
                      <Preferences />
                    </header>
                    <div className="min-h-0 flex-1">{children}</div>
                  </SidebarInset>
                </SidebarProvider>
              </TooltipProvider>
            </ChatStoreProvider>
            <Toaster position="bottom-right" richColors closeButton />
          </ThemeProvider>
        </LangProvider>
      </body>
    </html>
  );
}
