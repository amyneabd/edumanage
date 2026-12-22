import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MessageComposer } from "./MessageComposer";

afterEach(() => cleanup());

describe("MessageComposer", () => {
  it("sends on Enter, adds a line on Shift+Enter, then clears", async () => {
    const onSend = vi.fn().mockResolvedValue(undefined);
    render(<MessageComposer label="Écrire" onSend={onSend} />);
    const field = screen.getByLabelText("Écrire");
    await userEvent.type(field, "Ciao{Shift>}{Enter}{/Shift}Bella{Enter}");
    expect(onSend).toHaveBeenCalledExactlyOnceWith({ content: "Ciao\nBella", file: null });
    expect(field).toHaveValue("");
  });

  it("keeps the draft when sending fails", async () => {
    render(<MessageComposer label="Écrire" onSend={() => Promise.reject(new Error("offline"))} />);
    await userEvent.type(screen.getByLabelText("Écrire"), "Important{Enter}");
    expect(screen.getByLabelText("Écrire")).toHaveValue("Important");
    expect(screen.getByRole("button", { name: "Envoyer" })).toBeEnabled();
  });

  it("can send a file without text", async () => {
    const onSend = vi.fn().mockResolvedValue(undefined);
    render(<MessageComposer label="Écrire" onSend={onSend} />);
    expect(screen.getByRole("button", { name: "Envoyer" })).toBeDisabled();
    const file = new File(["x"], "devoir.pdf", { type: "application/pdf" });
    await userEvent.upload(screen.getByLabelText("Choisir un fichier"), file);
    await userEvent.click(screen.getByRole("button", { name: "Envoyer" }));
    expect(onSend).toHaveBeenCalledWith({ content: "", file });
  });
});
