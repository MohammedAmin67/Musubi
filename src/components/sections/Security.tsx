import { setupSecurity } from '@/animations/security';
import { securityFacts } from '@/config/site';
import { SplitLines } from '@/components/ui/SplitLines';
import { useGsapScope } from '@/hooks/useGsapScope';

export function Security() {
  const ref = useGsapScope<HTMLElement>(setupSecurity);
  const facts = securityFacts.filter((f) => f.verified);

  return (
    <section ref={ref} id="security" aria-labelledby="security-title" className="security relative px-6 py-32 md:px-16 md:py-44">
      <div className="mx-auto grid max-w-[110rem] gap-14 md:grid-cols-12">
        <h2 id="security-title" className="font-display text-[clamp(2.2rem,5vw,4.75rem)] font-medium leading-[1.02] tracking-[-0.015em] md:col-span-5">
          <span className="sr-only">Built around your own Google Drive.</span>
          <SplitLines lines={['Built around your', 'own Google Drive.']} />
        </h2>

        <dl className="md:col-span-6 md:col-start-7">
          {facts.map((f) => (
            <div key={f.title} data-fact className="relative py-7">
              <span data-rule className="absolute inset-x-0 top-0 block h-px origin-left bg-line" />
              <dt className="text-lg">{f.title}</dt>
              <dd data-fade className="mt-2 max-w-lg text-base leading-relaxed text-muted">
                {f.body}
              </dd>
            </div>
          ))}
          <div data-fact className="relative pt-7">
            <span data-rule className="absolute inset-x-0 top-0 block h-px origin-left bg-line" />
            <p data-fade className="max-w-lg text-sm leading-relaxed text-muted">
              Technical details such as requested permissions and credential handling will be documented here once they are confirmed for release.
            </p>
          </div>
        </dl>
      </div>
    </section>
  );
}
