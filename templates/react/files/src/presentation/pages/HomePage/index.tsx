import Welcome from "../../components/Welcome";

export default function HomePage({ title }: { title: string }) {
  return (
    <main>
      <Welcome title={title} />
    </main>
  );
}
