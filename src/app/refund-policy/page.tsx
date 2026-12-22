import type { Metadata } from 'next';
import Link from 'next/link';
import { absoluteUrl } from '@/lib/site';
import { LegalDoc, type LegalSection } from '@/components/legal/legal-doc';

export const metadata: Metadata = {
  title: 'Refund Policy',
  description: 'How to request a refund or cancel a paid BlogPilot subscription purchased through Paddle',
  alternates: { canonical: absoluteUrl('/refund-policy') },
};

const sections: LegalSection[] = [
  {
    title: '1. Who processes your payment?',
    body: 'Paid BlogPilot subscriptions are purchased through Paddle-hosted checkout. Paddle.com is the Merchant of Record for orders processed through Paddle. Our order process is conducted by our online reseller Paddle.com. Paddle.com is the Merchant of Record for all such orders. Paddle provides buyer support and handles returns and refunds in accordance with its Buyer Terms and Refund Policy.\n\nBlogPilot provides the software and product support. BlogPilot does not receive or store full payment-card numbers.',
  },
  {
    title: '2. How to request a refund',
    body: 'For a Paddle transaction, use the support or refund link in your Paddle receipt, open the “Manage transaction” link in your confirmation email, or visit https://paddle.net and select the relevant transaction. Follow the on-screen instructions to submit a refund or withdrawal request.\n\nPaddle reviews and processes the request under the Paddle Refund Policy and Buyer Terms that apply to your transaction. If your request concerns a BlogPilot product issue, you may also contact support@blogpilot.ai so we can investigate the issue and assist you.',
  },
  {
    title: '3. Refund eligibility and statutory rights',
    body: 'Paddle’s global policy generally treats transactions as non-refundable and non-exchangeable unless applicable law requires otherwise or Paddle approves a discretionary refund. Paddle may consider discretionary refund requests submitted within 14 days of the transaction date, but submitting a request within that period does not guarantee approval. Requests are assessed case by case.\n\nConsumers in the European Union, European Economic Area, Switzerland, and the United Kingdom may have statutory withdrawal rights for certain digital-content and subscription transactions. Under Paddle’s published policy, a 14-day withdrawal period may apply to eligible one-time purchases and the first payment under a subscription contract, subject to the conditions and exceptions described in Paddle’s policy. Certain digital-content withdrawal rights may be lost once supply begins where the consumer has given the required express consent and acknowledgement.\n\nYour mandatory rights under the consumer laws that apply to you are not reduced by this policy. For the full rules, including country-specific rights and exceptions, read Paddle’s current Refund Policy and Buyer Terms.',
  },
  {
    title: '4. Subscription cancellation',
    body: 'You can request cancellation from the Billing & Subscription controls in your BlogPilot workspace. For an active Paddle subscription, the cancellation is scheduled to take effect at the end of the current billing period and prevents the next renewal. You retain access to the paid plan until the scheduled cancellation takes effect, subject to the subscription status shown in your account.\n\nYou can also manage or cancel the subscription using the “Manage subscription” link in your Paddle confirmation email or through https://paddle.net. Deleting your BlogPilot account does not, by itself, cancel a recurring Paddle payment. Cancel the subscription separately before deleting your account.',
  },
  {
    title: '5. Technical problems or a product that is not as described',
    body: 'If a persistent technical issue prevents you from accessing a paid BlogPilot feature or the product is materially different from its description, contact support@blogpilot.ai first so we can investigate and try to resolve the issue. If it remains unresolved, you can ask Paddle to review your request through the support link in your receipt or at https://paddle.net. Statutory consumer rights remain unaffected.',
  },
  {
    title: '6. How approved refunds are processed',
    body: 'Where Paddle approves a refund, it generally returns the amount to the original payment method where possible. Processing and posting times depend on Paddle, the payment method, and the relevant bank or payment provider. Access to the refunded product may cease in accordance with Paddle’s policy and the status of the transaction.',
  },
  {
    title: '7. Duplicate charges and payment questions',
    body: 'If you believe you were charged more than once, cannot identify a transaction, or paid but did not receive the plan or credits, contact Paddle using the receipt or https://paddle.net. For a product-access or account issue, also contact support@blogpilot.ai. Never send full card numbers, security codes, passwords, or API keys.',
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
      updated="Last updated: December 22, 2026"
      jsonLdName="Refund Policy"
      description="BlogPilot refund policy for paid subscriptions"
      intro={
        <>
          <p>This policy explains how to request a refund and cancel a paid BlogPilot subscription purchased through Paddle. Paddle.com is the Merchant of Record for such orders.</p>
          <p>Read the <Link href="/terms" className="font-semibold text-[#1D4B37] underline underline-offset-4">Terms of Service</Link> and Paddle’s <a href="https://www.paddle.com/legal/refund-policy" target="_blank" rel="noreferrer" className="font-semibold text-[#1D4B37] underline underline-offset-4">Refund Policy</a> and <a href="https://www.paddle.com/legal/buyer-terms" target="_blank" rel="noreferrer" className="font-semibold text-[#1D4B37] underline underline-offset-4">Buyer Terms</a>. Paddle’s current rules and mandatory consumer rights govern refund eligibility.</p>
        </>
      }
      sections={sections}
      contactCard={{
        title: 'Need help with a purchase?',
        body: (
          <>
            <p>For a BlogPilot product or account issue, contact <a href="mailto:support@blogpilot.ai" className="font-semibold text-[#1D4B37] underline underline-offset-4">support@blogpilot.ai</a>.</p>
            <p className="mt-2">For a Paddle receipt, subscription, or refund request, visit <a href="https://paddle.net" target="_blank" rel="noreferrer" className="font-semibold text-[#1D4B37] underline underline-offset-4">paddle.net</a>.</p>
          </>
        ),
      }}
    />
  );
}
