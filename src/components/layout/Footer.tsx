"use client";

import { useState, type FormEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { motion } from "framer-motion";
import { Container } from "../ui/Container";

const FOOTER_LINKS = {
  company: [
    { label: "About Abbeygate", href: "/about" },
    { label: "Our Heritage", href: "/heritage" },
    { label: "Modern Slavery Statement", href: "/modern-slavery" },
    { label: "Our CSR Policy", href: "/privacy" },
  ],
  help: [
    { label: "My Account", href: "/account" },
    { label: "Refund & Returns", href: "/returns" },
    { label: "Contact Us", href: "/contact" },
    { label: "Request a Quote", href: "/quote" },
    { label: "FAQs", href: "/faqs" },
  ],
  information: [
    { label: "Our Blog", href: "/blog" },
    { label: "Resource Guide", href: "/resource-guide" },
    { label: "Artwork Specification", href: "/bespoke/artwork-specification" },
    { label: "Internal Page Layouts", href: "/internal-page-layouts" },
    { label: "Find your Diary Size", href: "/corporate-diary-sizes" },
  ],
};

const BrochureNewsletterSignup = () => {
  const [fname, setFname] = useState("");
  const [email, setEmail] = useState("");
  // Separate consent options; neither is pre-ticked.
  const [wantsNewsletter, setWantsNewsletter] = useState(false);
  const [wantsBrochure, setWantsBrochure] = useState(false);
  const [honeypot, setHoneypot] = useState("");
  const [status, setStatus] = useState<"idle" | "submitting" | "success" | "error">("idle");
  const [feedbackMessage, setFeedbackMessage] = useState("");

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (status === "submitting") return;

    if (!wantsNewsletter && !wantsBrochure) {
      setStatus("error");
      setFeedbackMessage("Please tick the newsletter, the brochure, or both.");
      return;
    }

    setStatus("submitting");
    setFeedbackMessage("");

    try {
      const res = await fetch("/api/newsletter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          fname,
          honeypot,
          newsletter: wantsNewsletter,
          brochure: wantsBrochure,
        }),
      });

      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        setStatus("error");
        setFeedbackMessage(
          data?.error || "Could not complete your request. Please check your email and try again."
        );
        return;
      }

      setStatus("success");
      setFeedbackMessage(data.message || "");
      setFname("");
      setEmail("");
    } catch {
      setStatus("error");
      setFeedbackMessage("Something went wrong. Please try again later.");
    }
  };

  const inputClass =
    "w-full rounded-sm border border-brand-border bg-white px-3.5 py-2.5 text-sm text-brand-body placeholder:text-brand-grey focus:border-brand-primary focus:outline-none";
  const labelClass =
    "block text-xs font-semibold uppercase tracking-wider text-brand-primary-dark mb-1";

  return (
    <section className="bg-brand-tint border-t border-brand-border border-b border-brand-soft py-10 md:py-12 overflow-hidden">
      <Container>
        <div className="flex flex-col md:flex-row items-center justify-between gap-10 md:gap-16 xl:gap-24">
          <div className="flex-1 w-full max-w-[720px]">
            <h3 className="text-brand-primary-dark text-[30px] font-bold mb-2 font-josefin">
              Want to see our brochure?
            </h3>
            <p className="text-brand-body text-[15px] leading-7 mb-6">
              Sign up to our newsletter and tick the box to request a PDF copy of our brochure,
              which will be sent to you by email.
            </p>

            {status === "success" ? (
              <div
                role="status"
                className="rounded-sm border border-brand-accent/40 bg-white px-5 py-4 text-brand-primary-dark"
              >
                <p className="font-josefin text-[16px] font-bold">
                  {wantsNewsletter ? "Thank you for signing up!" : "Thank you!"}
                </p>
                {(() => {
                  // Drop generic thank-you sentences (from Mailchimp or the API) so the heading isn't repeated.
                  const detail = feedbackMessage
                    .split(/(?<=[.!])\s+/)
                    .filter((s) => !/^thank you( for (signing up|subscribing))?[.!]?$/i.test(s.trim()))
                    .join(" ")
                    .trim();
                  return detail ? (
                    <p className="mt-1 font-work text-[14px] text-brand-body/85">{detail}</p>
                  ) : null;
                })()}
              </div>
            ) : (
              <form onSubmit={handleSubmit}>
                <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-3">
                  <div className="flex-1">
                    <label htmlFor="signup-fname" className={labelClass}>First Name</label>
                    <input
                      type="text"
                      id="signup-fname"
                      autoComplete="given-name"
                      className={inputClass}
                      placeholder="First name"
                      value={fname}
                      onChange={(e) => setFname(e.target.value)}
                      disabled={status === "submitting"}
                    />
                  </div>
                  <div className="flex-[1.4]">
                    <label htmlFor="signup-email" className={labelClass}>
                      Email Address <span className="text-brand-primary">*</span>
                    </label>
                    <input
                      type="email"
                      id="signup-email"
                      autoComplete="email"
                      className={inputClass}
                      placeholder="Enter your email address"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      disabled={status === "submitting"}
                    />
                  </div>
                </div>

                {/* Spam trap (bots fill it, people never see it). Keep the Mailchimp-style name: without it browsers
                    autofill this field, the API treats the person as a bot and silently drops the request. */}
                <div aria-hidden="true" style={{ position: "absolute", left: "-5000px" }}>
                  <input
                    type="text"
                    name="b_98ee814e4746bc18b8377ffdd_240c74cc41"
                    tabIndex={-1}
                    value={honeypot}
                    onChange={(e) => setHoneypot(e.target.value)}
                    autoComplete="off"
                  />
                </div>

                {/* Separate consent options: newsletter-only signups never receive the brochure, and vice versa. */}
                <fieldset className="mt-4 flex flex-col gap-2.5">
                  <legend className="sr-only">What would you like to receive?</legend>
                  <label className="flex items-start gap-3 cursor-pointer text-[14px] text-brand-body">
                    <input
                      type="checkbox"
                      checked={wantsNewsletter}
                      onChange={(e) => setWantsNewsletter(e.target.checked)}
                      disabled={status === "submitting"}
                      className="mt-0.5 h-4 w-4 rounded border-gray-300 accent-brand-primary cursor-pointer"
                    />
                    <span>Sign me up to the Abbeygate newsletter for new collections, offers and news.</span>
                  </label>
                  <label className="flex items-start gap-3 cursor-pointer text-[14px] text-brand-body">
                    <input
                      type="checkbox"
                      checked={wantsBrochure}
                      onChange={(e) => setWantsBrochure(e.target.checked)}
                      disabled={status === "submitting"}
                      className="mt-0.5 h-4 w-4 rounded border-gray-300 accent-brand-primary cursor-pointer"
                    />
                    <span>Please email me a PDF copy of the brochure.</span>
                  </label>
                  <p className="text-[12px] text-brand-grey">
                    You can unsubscribe from the newsletter at any time. See our{" "}
                    <Link href="/privacy" className="underline underline-offset-2">Privacy Policy</Link>.
                  </p>
                </fieldset>

                <button
                  type="submit"
                  disabled={status === "submitting"}
                  className="mt-5 w-full sm:w-auto inline-flex items-center justify-center px-8 py-3 text-sm font-medium bg-brand-primary text-white hover:bg-brand-primary-dark transition-colors duration-200 rounded-sm tracking-wide border border-brand-primary disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {status === "submitting" ? "Sending..." : "Submit"}
                </button>

                {status === "error" && feedbackMessage && (
                  <p role="alert" className="mt-2.5 text-sm text-red-700 font-work">
                    {feedbackMessage}
                  </p>
                )}
              </form>
            )}
          </div>

          {/* Brochure cover: no longer links to the PDF; the brochure is sent by email on request. */}
          <div className="flex justify-center md:justify-end flex-shrink-0">
            <motion.div
              initial={{ opacity: 0, y: 120, scale: 0.97 }}
              whileInView={{ opacity: 1, y: 0, scale: 1 }}
              viewport={{ once: true, amount: 0.45 }}
              transition={{ duration: 1.5, ease: [0.22, 1, 0.36, 1] }}
              className="w-[220px] md:w-[240px]"
            >
              <Image
                src="/images/resources/trade-brochure-2027.jpg"
                alt="Abbeygate 2027 Collection Trade Brochure"
                width={400}
                height={565}
                sizes="(max-width:768px) 220px, 240px"
                className="w-full h-auto object-contain shadow-[0_18px_45px_rgba(0,0,0,0.18)]"
              />
            </motion.div>
          </div>
        </div>
      </Container>
    </section>
  );
};

export const Footer = () => {
  return (
    <>
      <BrochureNewsletterSignup />
      <footer className="bg-brand-cream pt-16 pb-8 overflow-x-hidden">
        <Container>
          {/* Top Grid Section */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-y-12 gap-x-8 lg:gap-x-10 mb-14">

            <div className="sm:col-span-2 lg:col-span-2 flex flex-col gap-5">
              <Link href="/" className="inline-block max-w-[220px]">
                <Image
                  src="/images/logo/abbeygate-business-logo.png"
                  alt="Abbeygate Business"
                  width={220}
                  height={68}
                  className="w-[190px] sm:w-[200px] h-auto object-contain"
                  style={{ height: "auto" }}
                />
              </Link>
              <p className="text-brand-grey text-[15px] font-josefin leading-7">
                The Home of Quality Diaries,<br />Notebooks and Leather Gifts
              </p>
              <div className="flex flex-wrap items-center gap-4 mt-2">
                <Image src="/images/icons/cert-made-in-britain.webp" alt="UK Flag" width={50} height={40} className="h-7 sm:h-8 w-auto object-contain opacity-90 hover:opacity-100 transition-opacity duration-300" />
                <Image src="/images/icons/cert-bpma.webp" alt="BPMA" width={70} height={40} className="h-7 sm:h-8 w-auto object-contain opacity-90 hover:opacity-100 transition-opacity duration-300" />
                <Image src="/images/icons/cert-accredited.webp" alt="Accredited Member" width={90} height={40} className="h-7 sm:h-8 w-auto object-contain opacity-90 hover:opacity-100 transition-opacity duration-300" />
                <Image src="/images/icons/cert-sedex.webp" alt="Sedex" width={70} height={30} className="h-5 sm:h-6 w-auto object-contain opacity-90 hover:opacity-100 transition-opacity duration-300" />
              </div>
            </div>

            {/* Company Links */}
            <div className="lg:col-span-1">
              <h4 className="font-bold text-brand-primary-dark font-josefin text-sm tracking-wide mb-3 uppercase">Company</h4>
              <ul className="flex flex-col gap-2">
                {FOOTER_LINKS.company.map((link) => (
                  <li key={link.label}>
                    <Link href={link.href} className="text-brand-body text-[15px] hover:text-brand-grey transition-colors">
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            {/* Help Links */}
            <div className="lg:col-span-1">
              <h4 className="font-bold text-brand-primary-dark font-josefin text-sm tracking-wide mb-3 uppercase">Help</h4>
              <ul className="flex flex-col gap-2">
                {FOOTER_LINKS.help.map((link) => (
                  <li key={link.label}>
                    <Link href={link.href} className="text-brand-body text-[15px] hover:text-brand-grey transition-colors">
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            {/* Information Links */}
            <div className="lg:col-span-1">
              <h4 className="font-bold text-brand-primary-dark font-josefin text-sm tracking-wide mb-3 uppercase">Information</h4>
              <ul className="flex flex-col gap-2">
                {FOOTER_LINKS.information.map((link) => (
                  <li key={link.label}>
                    <Link href={link.href} className="text-brand-body text-[15px] hover:text-brand-grey transition-colors">
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            {/* Address */}
            <div className="lg:col-span-1">
              <h4 className="font-bold text-brand-primary-dark font-josefin text-sm tracking-wide mb-3 uppercase">Address</h4>
              <address className="not-italic text-brand-body text-[15px] leading-7">
                Abbeygate, Graphic House,<br />
                Portland Street, Walsall,<br />
                WS2 8AA
              </address>
            </div>
          </div>
          {/* Divider */}
          <div className="border-t border-brand-border w-full" />

          {/* Bottom Section */}
          <div className="flex flex-col lg:flex-row items-center justify-between gap-6 pt-8">
            <p className="text-[14px] text-brand-primary-dark">
              Abbeygate Business © 2026
            </p>

            <div className="flex flex-col items-center gap-2">
              <span className="text-[14px] text-brand-primary-dark">We accept</span>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <Image src="/images/icons/pay-visa.png" alt="Visa" width={44} height={26} className="h-7 w-auto object-contain" />
                <Image src="/images/icons/pay-mastercard.png" alt="MasterCard" width={44} height={26} className="h-7 w-auto object-contain" />
                <Image src="/images/icons/pay-jcb.png" alt="JCB" width={44} height={26} className="h-7 w-auto object-contain" />
                <Image src="/images/icons/pay-amex.png" alt="American Express" width={44} height={26} className="h-7 w-auto object-contain" />
                <Image src="/images/icons/pay-paypal.png" alt="Paypal" width={64} height={26} className="h-7 w-auto object-contain" />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2">
              <Link href="/privacy" className="text-[14px] text-brand-primary-dark hover:text-brand-grey transition-colors underline underline-offset-4">Privacy Policy</Link>
              <Link href="/terms" className="text-[14px] text-brand-primary-dark hover:text-brand-grey transition-colors underline underline-offset-4">Terms & Conditions</Link>
              <Link href="/cookies" className="text-[14px] text-brand-primary-dark hover:text-brand-grey transition-colors underline underline-offset-4">Cookies Policy</Link>
            </div>
          </div>
        </Container>
      </footer>
    </>
  );
};
