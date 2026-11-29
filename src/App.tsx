import { Badge, Card } from "@zircon-labs/primitives";
import styles from "./App.module.css";

export function App() {
  return (
    <main className={styles.playground}>
      <h1>Zircon Catalog Playground</h1>
      <Card padding="lg" tone="muted" aria-label="Primitives smoke test">
        <h2>Primitives</h2>
        <Badge tone="success">Ready</Badge>
      </Card>
    </main>
  );
}
