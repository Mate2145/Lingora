import type { Metadata } from "next";
import "./globals.css";
import { BubbleShell } from "@/components/bubble-shell";
import { FeedbackProvider } from "@/components/feedback-provider";

export const metadata: Metadata = {
  title: "Lingora",
  description: "Daily Serbian-Hungarian vocabulary training"
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <FeedbackProvider>
          <BubbleShell>{children}</BubbleShell>
        </FeedbackProvider>
      </body>
    </html>
  );
}
