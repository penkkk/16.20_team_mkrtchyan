export function HomeAccess() {
  return (
    <section
      aria-labelledby="home-access-title"
      className="relative z-10 mx-auto w-full max-w-6xl px-6 py-12 sm:px-10 sm:py-16"
      id="access"
    >
      <div className="pixel-panel grid gap-8 p-6 sm:p-8 lg:grid-cols-[minmax(0,0.7fr)_minmax(0,1.3fr)] lg:items-center lg:gap-12">
        <div>
          <h2 id="home-access-title" className="pixel-heading text-2xl font-medium leading-tight sm:text-3xl">
            Как получить доступ
          </h2>
          <p className="mt-3 text-sm leading-6 text-muted-foreground">
            Условия чтения зависят от книги.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="border-l-2 border-border pl-4">
            <p className="text-sm font-semibold text-foreground">Бесплатные книги</p>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              Открываются сразу после входа в аккаунт.
            </p>
          </div>
          <div className="border-l-2 border-border pl-4">
            <p className="text-sm font-semibold text-foreground">Остальные книги</p>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              Для чтения нужна активная подписка.
            </p>
          </div>
        </div>
      </div>
    </section>
  )
}
