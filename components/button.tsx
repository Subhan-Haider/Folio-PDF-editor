import { Slot } from "@radix-ui/react-slot";
export function Button({
  asChild,
  ...props
}: React.ComponentProps<"button"> & { asChild?: boolean }) {
  const Root = asChild ? Slot : "button";
  return <Root {...props} />;
}
