import { useParams } from 'react-router-dom';
import { defaultMonthEnd, monthLabel } from '../../domain/months';
import { TabHeader } from '../shared/TabHeader';
import t from '../shared/TabScreen.module.css';

/** Month-end (SCOPE §5.2). Scaffold v0.1.0: the route and the default month only. */
export function MonthEndPage() {
  const { month } = useParams();
  const shown = month && /^\d{4}-(0[1-9]|1[0-2])$/.test(month) ? month : defaultMonthEnd(new Date());
  return (
    <div className={t.screen}>
      <TabHeader title="Month-end" />
      <div className={t.scroll}>
        <div className={t.placeholderWrap}>
          <section className={`${t.glass} ${t.placeholderCard}`}>
            <p className={t.placeholderLabel}>Month-end</p>
            <h2 className={t.placeholderTitle}>{monthLabel(shown)}</h2>
            <p className={t.placeholderText}>One row per source with last month&#8217;s value, the keypad and &#8220;Same as last month&#8221; come here.</p>
          </section>
        </div>
      </div>
    </div>
  );
}
