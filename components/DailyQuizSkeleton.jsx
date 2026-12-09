'use client';

// Loading placeholders shaped like the screens they stand in for, so nothing jumps when the real content arrives.
// The shimmer (.dq-sk, defined in the page's <style>) stops for people who ask their device for reduced motion.

import { BRAND } from '@/lib/dailyquiz/theme';
import { card } from '@/lib/dailyquiz/ui';

export function Sk({ w = '100%', h = 14, r = 8, dark, style }) {
  return <span aria-hidden="true" className={`dq-sk${dark ? ' dark' : ''}`} style={{ display: 'block', width: w, height: h, borderRadius: r, flexShrink: 0, ...style }} />;
}

const Busy = ({ label = 'Loading', children, style }) => (
  <div role="status" aria-busy="true" aria-label={label} style={style}>{children}</div>
);

const darkPane = { background: BRAND.black, borderRadius: 22, padding: 'clamp(24px, 5vw, 40px)' };

// The strip of four numbers (streak, played, average, best).
export function StatsSkeleton() {
  return (
    <div style={{ ...card, marginTop: 16, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 18 }}>
      {[0, 1, 2, 3].map((i) => (
        <div key={i} style={{ display: 'grid', gap: 10 }}><Sk w={70} h={11} /><Sk w={56} h={28} r={6} /></div>
      ))}
    </div>
  );
}

// The whole page, while we find out who is logged in and what this week looks like.
export function PageSkeleton() {
  return (
    <Busy label="Loading the quiz">
      <div style={darkPane}>
        <Sk dark w={150} h={12} />
        <Sk dark w="62%" h={34} r={10} style={{ marginTop: 18 }} />
        <Sk dark w="44%" h={34} r={10} style={{ marginTop: 10 }} />
        <Sk dark w="70%" h={14} style={{ marginTop: 24 }} />
        <Sk dark w="55%" h={14} style={{ marginTop: 10 }} />
        <div style={{ display: 'flex', gap: 12, marginTop: 28, flexWrap: 'wrap' }}>
          <Sk dark w={170} h={50} r={12} /><Sk dark w={140} h={50} r={12} />
        </div>
      </div>
      <StatsSkeleton />
      <div style={{ ...card, marginTop: 16, display: 'grid', gap: 12 }}>
        <Sk w={190} h={20} />
        {[0, 1, 2].map((i) => <Sk key={i} h={46} r={12} />)}
      </div>
    </Busy>
  );
}

// Between pressing Start and the first question arriving.
export function QuestionSkeleton() {
  return (
    <Busy label="Getting your first question" style={{ ...card, padding: 'clamp(18px, 4vw, 32px)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
        <div style={{ display: 'grid', gap: 9 }}><Sk w={120} h={12} /><Sk w={90} h={20} /></div>
        <Sk w={80} h={80} r={40} />
      </div>
      <Sk h={14} r={7} style={{ margin: '24px 0 22px' }} />
      <div style={{ display: 'flex', justifyContent: 'space-between', margin: '0 0 24px' }}>
        {Array.from({ length: 10 }, (_, i) => <Sk key={i} w={18} h={18} r={9} />)}
      </div>
      <Sk w="92%" h={26} r={8} />
      <Sk w="60%" h={26} r={8} style={{ marginTop: 10 }} />
      <div style={{ display: 'grid', gap: 12, marginTop: 26 }}>
        {[0, 1, 2, 3].map((i) => <Sk key={i} h={60} r={14} />)}
      </div>
    </Busy>
  );
}

// The History tab while its numbers load.
export function HistorySkeleton() {
  return (
    <Busy label="Loading your history">
      <StatsSkeleton />
      <div style={{ ...card, marginTop: 16 }}>
        <Sk w={150} h={20} />
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 10, height: 110, margin: '18px 0 20px' }}>
          {[60, 85, 45, 100, 70, 90, 55, 80].map((h, i) => <Sk key={i} h={`${h}%`} r={6} style={{ flex: 1 }} />)}
        </div>
        <div style={{ display: 'grid', gap: 10 }}>
          {[0, 1, 2, 3].map((i) => <Sk key={i} h={52} r={12} />)}
        </div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(270px, 1fr))', gap: 14, marginTop: 16 }}>
        {[0, 1].map((i) => (
          <div key={i} style={{ ...card, display: 'grid', gap: 12 }}>
            <Sk w={120} h={16} />
            <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}><Sk w={44} h={44} r={22} /><div style={{ display: 'grid', gap: 8, flex: 1 }}><Sk w="55%" h={16} /><Sk w="35%" h={12} /></div></div>
            <Sk h={12} /><Sk w="70%" h={12} />
          </div>
        ))}
      </div>
    </Busy>
  );
}
