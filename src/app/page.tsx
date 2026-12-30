import Script from 'next/script';
import { ArrowUpRight, Plus } from 'lucide-react';
import Link from '@/components/ui/ProgressLink';
import { Wordmark } from '@/components/ui/Brand';
import { PeopleIcon, ReceiptIcon, WalletIcon } from '@/components/ui/Icons';
import BillCalculator from '@/components/BillCalculator';
import { origin, publicPage, siteDescription } from '@/lib/seo';
import './landing.css';

export const metadata = publicPage('/', 'Bill Split Calculator & Group Expense Tracker', siteDescription);

const steps = [
  { Icon: PeopleIcon, title: 'Count everyone', text: 'Include the person who paid. For a dinner with three friends and you, choose four people.' },
  { Icon: ReceiptIcon, title: 'Divide the total', text: 'Enter the final bill, including tax and tip. A ₹2,400 dinner split four ways comes to ₹600 each.' },
  { Icon: WalletIcon, title: 'Settle up', text: 'If you covered dinner, each friend owes you ₹600. You get ₹1,800 back and pay your own ₹600 share.' },
];

export default function Home() {
  const signup = process.env.LETSSPLIT_EMAIL_SIGNUP_ENABLED === 'true';
  const questions = [
    ['How does the bill splitter handle rounding?', 'The calculator divides the total in the smallest currency unit. For ₹100 split three ways, one person pays ₹33.34 and two pay ₹33.33. The shares add up to exactly ₹100.'],
    ['Does the calculator save my bill?', 'The calculator works in your browser and does not add anything to a group. To keep a history, open your workspace and add an expense to a group.'],
    ['What if we paid different amounts?', 'In a LetsSplit group, record how much each person paid, then split the expense equally, by exact amounts, by percentage or by shares. The balances show who owes money and who should get paid back.'],
    ['How do I join a group?', 'Open the private invite link, verify your email and request to join. Once your request is approved, you can see the group’s expenses and record new ones.'],
    ['Does LetsSplit send money?', 'No. Pay the other person separately, using their UPI details if available. Record the settlement in LetsSplit once you have paid.'],
    ['How do I log in?', 'Choose Log in and enter the email you used for LetsSplit. Use the code sent to that address to open your groups on this device.'],
  ];
  const data = {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'WebSite', name: 'LetsSplit', url: origin + '/', inLanguage: 'en' },
      { '@type': 'WebApplication', name: 'LetsSplit', url: origin + '/', description: siteDescription,
        operatingSystem: 'Web', applicationCategory: 'FinanceApplication', image: origin + '/letssplit-social.png' },
      { '@type': 'FAQPage', mainEntity: questions.map(([name, text]) => ({
        '@type': 'Question', name, acceptedAnswer: { '@type': 'Answer', text },
      })) },
    ],
  };
  return <div className="landing">
    <Script
      async
      src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-7359217244297308"
      crossOrigin="anonymous"
      strategy="lazyOnload"
    />
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }} />
    <header className="between">
      <Link href="/" className="brand"><Wordmark /></Link>
      <nav aria-label="Main">
        <a href="#how">How it works</a>
        <a href="#faq">FAQ</a>
        <a className="btn-primary" href="/auth/login">
          {signup ? 'Create account / Log in' : 'Log in'} <ArrowUpRight size={17} />
        </a>
      </nav>
    </header>
    <main>
      <BillCalculator />
      <section id="how" className="how">
        <h2>How to split a bill</h2>
        <ol>{steps.map(({ Icon, title, text }) =>
          <li key={title}>
            <span><Icon size={28} /></span>
            <h3>{title}</h3>
            <p>{text}</p>
          </li>)}</ol>
      </section>
      <section id="faq" className="questions">
        <h2>Common questions</h2>
        <div>{questions.map(([q, a]) =>
          <details key={q}>
            <summary>{q}<Plus aria-hidden="true" size={22} /></summary>
            <p>{a}</p>
          </details>)}
        </div>
      </section>
    </main>
  </div>;
}
