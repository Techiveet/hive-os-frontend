import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Create a workspace",
  description: "Open a workspace for your business: your name, your kind of business, and a plan.",
};

export default function SignupLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}
