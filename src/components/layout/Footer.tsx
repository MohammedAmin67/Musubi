import { site } from '@/config/site';

export function Footer() {
  return (
    <footer className="border-t border-line px-6 py-10 md:px-16">
      <div className="mx-auto flex max-w-[110rem] flex-col justify-between gap-3 text-sm text-muted md:flex-row">
        <p>
          {site.name} <span lang="ja">{site.kanji}</span>. Backup for your Windows downloads.
        </p>
        <p>© {new Date().getFullYear()} Musubi</p>
      </div>
    </footer>
  );
}
