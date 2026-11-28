import { createElement } from "https://esm.sh/react@19.2.0";
import { createRoot } from "https://esm.sh/react-dom@19.2.0/client?deps=react@19.2.0";

createRoot(document.getElementById("root")).render(
  createElement("h1", null, "Hola, React")
);
