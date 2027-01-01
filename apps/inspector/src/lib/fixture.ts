export const synthetic = {
  title: "Account menu interaction",
  source: "src/components/AccountMenu.tsx",
  line: 1,
  code: [
    "export function AccountMenu() {",
    "  const [open, setOpen] = useState(false);",
    "",
    "  return (",
    "    <button onClick={() => setOpen(!open)}>",
    "      Account",
    "    </button>",
    "  );",
    "}",
  ],
};
