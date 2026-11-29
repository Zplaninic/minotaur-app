import { useLocalSearchParams } from "expo-router";
import { MemberScreen } from "../../../src/features/members/MemberScreen";

export default function MemberRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <MemberScreen memberId={id} />;
}
