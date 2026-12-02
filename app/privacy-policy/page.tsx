import Link from "next/link";

export const metadata = {
  title: "Privacy Policy | Prakhar's Comic World",
  description: "How Prakhar's Comic World collects and uses information when you visit our website or place an order.",
};

export default function PrivacyPolicyPage() {
  return (
    <main className="min-h-screen bg-slate-950 px-4 pb-20 pt-28 text-white">
      <article className="mx-auto max-w-3xl">
        <p className="text-sm font-semibold uppercase tracking-widest text-cyan-300">Prakhar's Comic World</p>
        <h1 className="mt-3 text-4xl font-black text-yellow-400">Privacy Policy</h1>
        <p className="mt-3 text-sm text-slate-400">Last updated: 2 December 2026</p>

        <div className="mt-8 space-y-7 leading-7 text-slate-300">
          <section>
            <h2 className="text-xl font-bold text-white">Information we collect</h2>
            <p className="mt-2">When you place an order, we may collect your name, mobile number, email address, delivery address, PIN code and order details so that we can process payment, deliver your order and provide customer support.</p>
          </section>
          <section>
            <h2 className="text-xl font-bold text-white">Cookies, analytics and advertising</h2>
            <p className="mt-2">Our website uses the Meta Pixel provided by Meta Platforms to understand visits and actions on our website, measure advertising performance and help show relevant ads. This may include events such as page views, product views and checkout starts. Meta may use cookies or similar technologies and receive information such as your browser, device, pages visited and actions taken on this website.</p>
            <p className="mt-2">You can manage cookies and advertising preferences through your browser settings and Meta's ad settings. Blocking cookies or tracking technologies may affect some website or advertising features.</p>
          </section>
          <section>
            <h2 className="text-xl font-bold text-white">Payments and delivery partners</h2>
            <p className="mt-2">Online payments are processed by Razorpay. Shipping and delivery services are provided through Shiprocket and its courier partners. These providers process the information needed to complete their services under their own privacy policies. We do not store your full card or UPI credentials on our website.</p>
          </section>
          <section>
            <h2 className="text-xl font-bold text-white">How we use information</h2>
            <p className="mt-2">We use information to manage orders, verify contact details, arrange delivery, respond to enquiries, maintain business records, protect the website and understand the performance of our website and advertising.</p>
          </section>
          <section>
            <h2 className="text-xl font-bold text-white">Sharing and retention</h2>
            <p className="mt-2">We share relevant information with service providers such as payment, messaging and shipping partners only as needed to operate the store and fulfil orders. We retain order and customer information for as long as reasonably needed for these purposes, legal obligations and dispute resolution.</p>
          </section>
          <section>
            <h2 className="text-xl font-bold text-white">Your choices and contact</h2>
            <p className="mt-2">You can contact us to ask about the personal information associated with your order or request a correction, subject to applicable legal and record-keeping requirements. For privacy questions, email <a className="font-semibold text-cyan-300 underline" href="mailto:abhivanthsingh16@gmail.com">abhivanthsingh16@gmail.com</a>.</p>
          </section>
        </div>
        <Link href="/" className="mt-10 inline-block rounded-full bg-yellow-400 px-6 py-3 font-bold text-black">Back to Home</Link>
      </article>
    </main>
  );
}
