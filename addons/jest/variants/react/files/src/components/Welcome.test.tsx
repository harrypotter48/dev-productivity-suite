import { render, screen } from "@testing-library/react";

import Welcome from "./Welcome";

describe("Welcome", () => {
  it("shows the title", () => {
    render(<Welcome title="mundo" />);
    expect(screen.getByRole("heading")).toHaveTextContent("Hola, mundo");
  });
});
