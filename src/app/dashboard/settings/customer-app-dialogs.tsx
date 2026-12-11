"use client";

import { useMutation } from "convex/react";
import { ConvexError } from "convex/values";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { api } from "../../../../convex/_generated/api";
import type { Id } from "../../../../convex/_generated/dataModel";

type RegenerateClientKeyDialogProps = {
  customerAppId: Id<"customerApps">;
  appName: string;
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
};

export function RegenerateClientKeyDialog(
  props: RegenerateClientKeyDialogProps,
) {
  return (
    <Dialog open={props.isOpen} onOpenChange={props.onOpenChange}>
      <DialogContent>
        <RegenerateClientKeyForm {...props} />
      </DialogContent>
    </Dialog>
  );
}

// Mounted only while the dialog is open, so error and loading state reset cleanly.
function RegenerateClientKeyForm({
  customerAppId,
  appName,
  onOpenChange,
}: RegenerateClientKeyDialogProps) {
  const regenerateClientKey = useMutation(api.customerApps.regenerateClientKey);
  const [isRegenerating, setIsRegenerating] = useState(false);
  const [error, setError] = useState("");

  const confirm = async () => {
    setIsRegenerating(true);
    setError("");

    try {
      await regenerateClientKey({ customerAppId });
      onOpenChange(false);
    } catch (caughtError) {
      setError(
        readMutationError(caughtError, "Client Key could not be regenerated."),
      );
      setIsRegenerating(false);
    }
  };

  return (
    <>
      <DialogTitle>Regenerate Client Key</DialogTitle>
      <DialogDescription>
        Regenerating the Client Key for {appName} immediately invalidates the
        current key. Update the embed snippet in your Customer App so new
        Feedback Submissions continue working.
      </DialogDescription>
      {error ? (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      ) : null}
      <div className="flex justify-end gap-2 pt-1">
        <Button
          variant="outline"
          className="rounded-lg"
          disabled={isRegenerating}
          onClick={() => onOpenChange(false)}
        >
          Cancel
        </Button>
        <Button
          variant="destructive"
          className="rounded-lg"
          disabled={isRegenerating}
          onClick={() => void confirm()}
        >
          {isRegenerating ? "Regenerating..." : "Regenerate key"}
        </Button>
      </div>
    </>
  );
}

type DeleteCustomerAppDialogProps = {
  customerAppId: Id<"customerApps">;
  appName: string;
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
};

export function DeleteCustomerAppDialog(props: DeleteCustomerAppDialogProps) {
  return (
    <Dialog open={props.isOpen} onOpenChange={props.onOpenChange}>
      <DialogContent>
        <DeleteCustomerAppForm {...props} />
      </DialogContent>
    </Dialog>
  );
}

function DeleteCustomerAppForm({
  customerAppId,
  appName,
  onOpenChange,
}: DeleteCustomerAppDialogProps) {
  const deleteCustomerApp = useMutation(api.customerApps.deleteCustomerApp);
  const [confirmation, setConfirmation] = useState("");
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState("");
  const canDelete = confirmation.trim() === appName;

  const confirm = async () => {
    if (!canDelete) {
      return;
    }

    setIsDeleting(true);
    setError("");

    try {
      await deleteCustomerApp({ customerAppId });
      onOpenChange(false);
    } catch (caughtError) {
      setError(
        readMutationError(caughtError, "Customer App could not be deleted."),
      );
      setIsDeleting(false);
    }
  };

  return (
    <>
      <DialogTitle>Delete Customer App</DialogTitle>
      <DialogDescription>
        Deleting {appName} permanently removes this Customer App, invalidates
        its Client Key, and deletes its Feedback Items. Feedback Issues shared
        with other Customer Apps are preserved with their remaining reports.
      </DialogDescription>
      <label
        className="grid gap-1.5 text-sm"
        htmlFor={`delete-app-confirm-${customerAppId}`}
      >
        <span className="font-medium text-ink-soft">
          Type <span className="font-semibold text-foreground">{appName}</span>{" "}
          to confirm
        </span>
        <Input
          id={`delete-app-confirm-${customerAppId}`}
          aria-label="Confirm Customer App name"
          className="h-9 rounded-lg border-line"
          placeholder={appName}
          value={confirmation}
          onChange={(event) => setConfirmation(event.target.value)}
        />
      </label>
      {error ? (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      ) : null}
      <div className="flex justify-end gap-2 pt-1">
        <Button
          variant="outline"
          className="rounded-lg"
          disabled={isDeleting}
          onClick={() => onOpenChange(false)}
        >
          Cancel
        </Button>
        <Button
          variant="destructive"
          className="rounded-lg"
          disabled={!canDelete || isDeleting}
          onClick={() => void confirm()}
        >
          {isDeleting ? "Deleting..." : "Delete app"}
        </Button>
      </div>
    </>
  );
}

function readMutationError(error: unknown, fallback: string) {
  return error instanceof ConvexError
    ? String(error.data ?? fallback)
    : fallback;
}
