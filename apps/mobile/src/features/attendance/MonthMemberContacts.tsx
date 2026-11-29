import { useRouter } from "expo-router";
import { StyleSheet, Text, View } from "react-native";
import { useAbility } from "../../api/auth";
import { useMember } from "../../api/members";
import { Button } from "../../components/Button";
import { fieldStyles } from "../../components/fieldStyles";
import { formatPersonName } from "../../lib/format";
import { useMessages } from "../../lib/messages";
import { bodyLineHeight, colors, fonts, fontSizes, radii, shadows, spacing } from "../../theme/tokens";
import { ContactLink } from "../members/ContactLink";

type MonthMemberContactsProps = {
  memberId: string;
};

// Who to call about the member, and a way to their full details. An extra on
// the form: it shows once loaded and stays away when it cannot load.
export const MonthMemberContacts = ({ memberId }: MonthMemberContactsProps) => {
  const { t } = useMessages();
  const router = useRouter();
  const canOpen = useAbility().can("read", "Member");
  const member = useMember(memberId);

  if (!member.data) {
    return null;
  }
  const people = [...member.data.guardians, member.data].flatMap((person) =>
    person.phone ? [{ id: person.id, name: formatPersonName(person), phone: person.phone }] : [],
  );
  if (people.length === 0 && !canOpen) {
    return null;
  }
  return (
    <View style={fieldStyles.field}>
      <Text accessibilityRole="header" style={styles.title}>
        {t("contact.title")}
      </Text>
      {people.map((person) => (
        <View key={`${person.id}-${person.phone}`} style={styles.card}>
          <Text style={styles.name}>{person.name}</Text>
          <ContactLink scheme="tel" value={person.phone} label={t("contact.call", { name: person.name })} />
        </View>
      ))}
      {canOpen ? (
        <Button
          label={t("contact.openMember")}
          variant="secondary"
          onPress={() => router.push({ pathname: "/members/[id]", params: { id: memberId } })}
        />
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  title: {
    color: colors.greenDark,
    fontFamily: fonts.bodySemibold,
    fontSize: fontSizes.md,
    lineHeight: bodyLineHeight(fontSizes.md),
  },
  card: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    columnGap: spacing[4],
    paddingHorizontal: spacing[4],
    borderRadius: radii.lg,
    ...shadows.raised,
    backgroundColor: colors.beige10,
  },
  name: {
    color: colors.greenDark,
    fontFamily: fonts.bodySemibold,
    fontSize: fontSizes.md,
    lineHeight: bodyLineHeight(fontSizes.md),
  },
});
