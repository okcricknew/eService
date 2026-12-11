
export async function getServerSideProps() {
  return {
    redirect: {
      destination: "/admin/dashboar",
      permanent: false,
    },
  };
}

export default function AdminIndex() {
  return null;
}
