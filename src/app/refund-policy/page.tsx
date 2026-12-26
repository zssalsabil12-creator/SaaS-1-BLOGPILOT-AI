import type { Metadata } from 'next';
import Link from 'next/link';
import { absoluteUrl } from '@/lib/site';
import { LegalDoc, type LegalSection } from '@/components/legal/legal-doc';

export const metadata: Metadata = {
  title: 'Refund Policy',
  description: 'How refund requests and subscription cancellations work for new BlogPilot purchases made through Polar',
  alternates: { canonical: absoluteUrl('/refund-policy') },
};

const sections: LegalSection[] = [
  {
    title: '1. Who processes your payment?',
    body: 'New paid BlogPilot subscriptions are purchased through Polar-hosted checkout. Polar acts as the Merchant of Record and authorized reseller for these transactions. Under Polar’s Buyer Terms, the purchase is made from Polar while BlogPilot provides the software and the rights to use it under BlogPilot’s Terms. Polar processes checkout and buyer-side payment matters; BlogPilot receives the transaction and subscription details needed to activate and manage the account. BlogPilot does not receive or store full payment-card numbers. Any older Paddle transaction, if applicable, remains subject to the provider and terms shown on its original receipt.',
  },
  {
    title: '2. How to request a refund',
    body: 'For a new Polar transaction, follow the buyer-support instructions in your Polar order confirmation or contact Polar at support@polar.sh to raise a billing or refund request. For a BlogPilot product, account, or access issue, contact support@blogpilot.ai as well so we can investigate and assist. Include the order reference where available, but never send full payment-card numbers, security codes, passwords, or API keys. Older Paddle purchases, if any, should be handled using the instructions on the original Paddle receipt.',
  },
  {
    title: '3. Refund eligibility and statutory rights',
    body: 'Refund requests for Polar purchases are assessed under applicable law, Polar’s Buyer Terms, the applicable refund policy, and card-network rules. Polar’s Buyer Terms state that fees for elapsed subscription billing periods are non-refundable except where required by law or where the product has not been provided. Polar may deny a request where it reasonably determines fraud, abuse, misuse, or non-compliance with the applicable refund policy.\n\nConsumer withdrawal, cooling-off, and other statutory rights depend on the laws that apply to the buyer and the transaction. This policy does not waive or reduce any mandatory consumer right or remedy. Do not assume that a universal 14-day refund period applies to every purchase or subscription; review the terms presented at checkout and Polar’s current Buyer Terms for the transaction-specific rules.',
  },
  {
    title: '4. Subscription cancellation',
    body: 'You can open the Polar customer portal from the Billing & Subscription area in your BlogPilot workspace to manage or cancel an active Polar subscription. Under Polar’s Buyer Terms, cancellation may be requested at any time and generally takes effect at the next billing cycle; check the confirmation and subscription status shown by Polar. You may also use the customer-portal link in your Polar emails or contact support@polar.sh.\n\nDeleting your BlogPilot account does not, by itself, cancel a recurring Polar subscription. Cancel it separately before deleting your account. Any older Paddle subscription, if applicable, must be managed using the instructions in its original Paddle receipt.',
  },
  {
    title: '5. Technical problems or a product that is not as described',
    body: 'If a persistent technical issue prevents access to a paid BlogPilot feature or the product is materially different from its description, contact support@blogpilot.ai first so we can investigate. For a Polar purchase, you may also contact Polar through the support details in your order confirmation or at support@polar.sh. Polar’s Buyer Terms describe the remedies available where technical problems prevent or unreasonably delay delivery of the product. Mandatory consumer rights remain unaffected.',
  },
  {
    title: '6. How approved refunds are processed',
    body: 'Where Polar approves a refund, the refund is processed under the applicable transaction and payment-provider rules. The time for the refund to appear depends on Polar, the payment method, and the relevant bank or payment provider. Access to the paid product or subscription may change according to the transaction status and the applicable terms.',
  },
  {
    title: '7. Duplicate charges and payment questions',
    body: 'If you believe you were charged more than once, cannot identify a transaction, or paid but did not receive the plan or credits, contact Polar using the support details in your order confirmation or at support@polar.sh. For a product-access or account issue, also contact support@blogpilot.ai. For an older Paddle transaction, use the support details on that original receipt. Never send full card numbers, security codes, passwords, or API keys.',
  },
  {
    title: '8. Changes to this policy',
    body: 'We may update this policy when our subscription process, payment arrangements, or legal obligations change. The policy in effect for your transaction applies, subject always to mandatory rights under applicable law.',
  },
];

export default function RefundPolicyPage() {
  return (
    <LegalDoc
      currentPath="/refund-policy"
      breadcrumb="Refunds"
      kicker="Legal"
      title="Refund Policy"
      lede="How refund requests, statutory withdrawal rights, and subscription cancellation work for paid BlogPilot plans"
      updated="Last updated: December 26, 2026"
      jsonLdName="Refund Policy"
      description="BlogPilot refund policy for paid subscriptions"
      intro={
        <>
          <p>This policy explains how refunds and subscription cancellations work for new paid BlogPilot purchases made through Polar, which acts as Merchant of Record for those transactions. Older Paddle transactions, if any, remain subject to their original terms.</p>
          <p>Read the <Link href="/terms" className="font-semibold text-[#1D4B37] underline underline-offset-4">Terms of Service</Link> and <a href="https://polar.sh/legal/checkout-buyer-terms" target="_blank" rel="noreferrer" className="font-semibold text-[#1D4B37] underline underline-offset-4">Polar Buyer Terms</a>. Polar’s transaction terms and mandatory consumer rights govern the applicable payment, cancellation, and refund process.</p>
        </>
      }
      sections={sections}
      contactCard={{
        title: 'Need help with a purchase?',
        body: (
          <>
            <p>For a BlogPilot product or account issue, contact <a href="mailto:support@blogpilot.ai" className="font-semibold text-[#1D4B37] underline underline-offset-4">support@blogpilot.ai</a>.</p>
            <p className="mt-2">For Polar billing or buyer support, contact <a href="mailto:support@polar.sh" className="font-semibold text-[#1D4B37] underline underline-offset-4">support@polar.sh</a> or follow the support link in your Polar order confirmation. Older Paddle transactions, if any, should be handled using their original receipt links.</p>
          </>
        ),
      }}
    />
  );
}
