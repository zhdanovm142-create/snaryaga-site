export default function NotFound() {
  return (
    <section className="wrap section">
      <span className="eyebrow">Ошибка 404</span>
      <h1>Страница не найдена</h1>
      <p>Проверьте адрес или найдите модель в каталоге.</p>
      <a className="btn solid" href="/catalog/">
        В каталог
      </a>
    </section>
  );
}
