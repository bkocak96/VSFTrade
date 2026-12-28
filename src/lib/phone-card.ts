import type * as React from "react";

/** US-212: telefonda journal kartının kendisi incelemeyi açar; iç denetimler ve portal pencereleri hariç. */
export function cardProps(phone: boolean, open: () => void) {
  if (!phone) return {};
  const own = (event: React.SyntheticEvent) => {
    const target = event.target as HTMLElement;
    return event.currentTarget.contains(target) && !target.closest("button, a, select, input");
  };
  return {
    tabIndex: 0,
    "data-vsf": "journal-card",
    onClick: (event: React.MouseEvent) => {
      if (own(event)) open();
    },
    onKeyDown: (event: React.KeyboardEvent) => {
      if ((event.key !== "Enter" && event.key !== " ") || event.target !== event.currentTarget) return;
      event.preventDefault();
      open();
    },
  };
}
