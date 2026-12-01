import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { openPomodoroWidget, type StudyWidgetHost } from "@/lib/study-widget-host";
import { PomodoroButton } from "./PomodoroButton";
import { PomodoroProvider, usePomodoro } from "./PomodoroProvider";

vi.mock("@/lib/vault-bridge", () => ({ isDesktop: () => true }));
vi.mock("@/lib/study-widget-host", () => ({ openPomodoroWidget: vi.fn() }));

class FakePomodoroWidgetHost implements StudyWidgetHost {
  target = document.createElement("div");
  dispose = vi.fn(() => this.target.remove());
}

function StudyTimerAction() {
  const { toggleStudyWidget } = usePomodoro();
  return <button onClick={toggleStudyWidget}>Toggle study timer</button>;
}

it("hides the widget close button when study owns the timer and closes it with the study toggle", async () => {
  const user = userEvent.setup();
  const popup = new FakePomodoroWidgetHost();
  document.body.append(popup.target);
  vi.mocked(openPomodoroWidget).mockReturnValue(popup);
  render(<PomodoroProvider><StudyTimerAction /></PomodoroProvider>);
  const toggle = screen.getByRole("button", { name: "Toggle study timer" });
  await user.click(toggle);
  expect(within(popup.target).getByRole("timer")).toBeInTheDocument();
  expect(within(popup.target).queryByRole("button", { name: "Fechar widget do Pomodoro" })).not.toBeInTheDocument();
  await user.click(toggle);
  expect(popup.dispose).toHaveBeenCalledOnce();
});

it("shares the timer with the widget and keeps the current cycle after closing it", async () => {
  const user = userEvent.setup();
  const popup = new FakePomodoroWidgetHost();
  document.body.append(popup.target);
  vi.mocked(openPomodoroWidget).mockReturnValue(popup);
  const app = render(<PomodoroProvider><PomodoroButton /></PomodoroProvider>);
  await user.click(screen.getByTitle("Mostrar o pomodoro"));
  await user.click(screen.getByRole("button", { name: "Abrir Pomodoro como widget" }));
  const widget = within(popup.target);
  expect(widget.getByRole("timer")).toHaveTextContent("25:00");
  await user.click(widget.getByRole("button", { name: "Pular ciclo" }));
  expect(widget.getByRole("timer")).toHaveTextContent("05:00");
  const clockStyle = widget.getByLabelText("Estilo do relógio");
  try {
    await user.selectOptions(clockStyle, "analog");
    expect(clockStyle).toHaveValue("analog");
    expect(widget.getByRole("timer")).toHaveTextContent("05:00");
    await user.selectOptions(clockStyle, "progress");
    expect(clockStyle).toHaveValue("progress");
    expect(widget.getByRole("timer")).toHaveTextContent("05:00");
  } finally {
    localStorage.removeItem("neuralabs.pomodoro.clock-style");
  }
  expect(within(app.container).getByText("05:00")).toBeInTheDocument();
  await user.click(widget.getByRole("button", { name: "Fechar widget do Pomodoro" }));
  expect(popup.dispose).toHaveBeenCalledOnce();
  expect(screen.getByText("05:00")).toBeInTheDocument();
});
