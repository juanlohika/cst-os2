import NextAuth from "next-auth";
import Google from "next-auth/providers/google";

const ALLOWED_DOMAINS = (
  process.env.ALLOWED_DOMAINS ?? "mobileoptima.com,tarkie.com"
).split(",");

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [
    Google({
      clientId:     process.env.GOOGLE_CLIENT_ID!,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
    }),
  ],

  callbacks: {
    async signIn({ profile }) {
      const email  = profile?.email ?? "";
      const domain = email.split("@")[1];
      return ALLOWED_DOMAINS.includes(domain);
    },

    async jwt({ token, account }) {
      if (account?.access_token) {
        token.googleAccessToken = account.access_token;
      }
      return token;
    },

    async session({ session, token }) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (session as unknown as Record<string, unknown>).accessToken = token.googleAccessToken;
      return session;
    },
  },

  pages: {
    signIn:  "/auth/login",
    error:   "/auth/error",
    signOut: "/auth/login",
  },
});
