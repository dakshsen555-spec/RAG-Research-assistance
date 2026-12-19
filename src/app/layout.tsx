import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "RetrievalResearchCopilot | RAG Agentic Research Workspace",
  description: "Full-stack RAG research platform with LangGraph, Supabase pgvector, Gemini, and Tavily.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[#080808] text-[#ece8dc] antialiased">
        {children}
      </body>
    </html>
  );
}
