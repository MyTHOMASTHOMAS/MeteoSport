/**
 * Service indisponible (`ECR-TRANS-05`) et options repliées de la suggestion
 * (`ECR-TRAIL-07`).
 */
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it } from "vitest";

import { ServiceUnavailableScreen } from "../../../src/components/features/app-shell/service-unavailable-screen.js";
import { RouteSuggestionForm } from "../../../src/components/features/trail/route-suggestion-form.js";

afterEach(cleanup);

describe("service indisponible", () => {
  it("invite à réessayer dans quelques minutes", () => {
    render(<ServiceUnavailableScreen />);

    expect(
      screen.getByRole("heading", {
        name: "Service momentanément indisponible",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Réessayez dans quelques minutes."),
    ).toBeInTheDocument();
  });
});

describe("suggestion de trace", () => {
  function monter(): HTMLDetailsElement {
    render(
      <MemoryRouter>
        <RouteSuggestionForm />
      </MemoryRouter>,
    );
    return screen
      .getByText("Options (facultatif)")
      .closest("details") as HTMLDetailsElement;
  }

  it("replie le dénivelé et la difficulté", () => {
    const options = monter();

    expect(options.open).toBe(false);
    expect(options).toContainElement(
      screen.getByLabelText("Dénivelé accepté (m)"),
    );
    expect(options).toContainElement(
      screen.getByLabelText("Difficulté maximale"),
    );
  });

  it("rouvre les options pour montrer une erreur qu'elles contiennent", async () => {
    const options = monter();
    await userEvent.type(
      screen.getByLabelText("Dénivelé accepté (m)"),
      "-5",
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Suggérer une trace" }),
    );

    expect(options.open).toBe(true);
  });
});
