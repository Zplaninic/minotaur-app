type EmailTextProps = {
  email: string;
};

// An email address that, when it does not fit on one line, breaks before the
// "@" instead of anywhere in the domain.
export const EmailText = ({ email }: EmailTextProps) => {
  const at = email.lastIndexOf("@");
  return (
    <>
      {email.slice(0, at)}
      <wbr />
      {email.slice(at)}
    </>
  );
};
