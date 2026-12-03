import { TabHeader } from '../shared/TabHeader';
import t from '../shared/TabScreen.module.css';

/** Graph (SCOPE §5.3). Scaffold v0.1.0. */
export function GraphPage() {
  return (
    <div className={t.screen}>
      <TabHeader title="Graph" />
      <div className={t.scroll}>
        <div className={t.placeholderWrap}>
          <section className={`${t.glass} ${t.placeholderCard}`}>
            <h2 className={t.placeholderTitle}>The graph comes here</h2>
            <p className={t.placeholderText}>Total and sources over a chosen period, with a linear forecast.</p>
          </section>
        </div>
      </div>
    </div>
  );
}
