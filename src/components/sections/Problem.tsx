import { setupProblem } from '@/animations/problem';
import { FileChip } from '@/components/ui/FileChip';
import { demoFiles } from '@/data/files';
import { useGsapScope } from '@/hooks/useGsapScope';

const BEATS = [
  'Every download lands somewhere on this machine.',
  'Wallpapers. Documents. Installers. Years of them.',
  'Then Windows is reset, or the laptop is replaced.',
  'And none of it comes with you.',
] as const;

export function Problem() {
  const ref = useGsapScope<HTMLElement>(setupProblem);

  return (
    <section ref={ref} id="problem" aria-label="The problem" className="story relative h-[100svh] min-h-[34rem] w-full overflow-hidden">
      <div className="story-decor absolute inset-0" aria-hidden="true">
        {demoFiles.map((f) => (
          <div
            key={f.name}
            data-file
            data-depth={f.depth}
            data-y={f.y}
            className={`absolute h-0 w-0 ${f.mobile ? '' : 'hidden md:block'}`}
            style={{ left: `${f.x}%`, top: `${f.y}%` }}
          >
            <div data-float className="absolute left-0 top-0">
              <FileChip name={f.name} kind={f.kind} depth={f.depth} />
            </div>
          </div>
        ))}
        <div className="absolute bottom-8 right-6 text-right text-sm text-muted md:right-16">
          <p>C:\Users\You\Downloads</p>
          <p data-count className="mt-1 text-fg tabular-nums" />
        </div>
      </div>

      <div className="story-beats absolute inset-x-6 bottom-[14%] grid md:inset-x-16 md:bottom-[12%] md:max-w-[56rem]">
        {BEATS.map((text) => (
          <h2 key={text} data-beat className="beat-title col-start-1 row-start-1">
            {text}
          </h2>
        ))}
      </div>
    </section>
  );
}
