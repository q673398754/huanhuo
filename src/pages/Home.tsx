import { Hero } from '../components/Hero';
import { TaskHall } from '../components/TaskHall';

export function Home() {
  return (
    <>
      <Hero />
      <section id="hall" className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <TaskHall />
      </section>
    </>
  );
}
