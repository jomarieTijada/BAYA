import React from "react";
import { router } from "expo-router";
import { MentorAuthEntry, OtpScreen } from "../../presentation/components/mentor/AuthScreen";
export default function Verify() {
  return (
    <MentorAuthEntry><OtpScreen onBack={() => router.replace("/mentor")} onOutcome={() => {}} /></MentorAuthEntry>
  );
}
