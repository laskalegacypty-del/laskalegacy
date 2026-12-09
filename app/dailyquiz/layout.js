const description = 'A new Western Mounted Games and horse knowledge quiz every Monday. Ten questions, fifteen seconds each, easy to hard. Free to play.';

export const metadata = {
  title: 'Laska Legacy | Weekly Quiz',
  description,
  alternates: { canonical: 'https://www.laskalegacy.co.za/dailyquiz' },
  openGraph: { title: 'Laska Legacy | Weekly Quiz', description, url: 'https://www.laskalegacy.co.za/dailyquiz', type: 'website' },
};

export default function DailyQuizLayout({ children }) {
  return children;
}
