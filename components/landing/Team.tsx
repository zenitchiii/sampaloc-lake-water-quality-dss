import Image from "next/image";
import { team } from "../../lib/landing-content";

export default function Team() {
  return (
    <div className="researchers">
      <ul>
        {team.people.map(({ name, photo }) => (
          <li key={name}>
            <Image
              src={`/images/team/${photo}.webp`}
              alt={name}
              width={44}
              height={44}
            />
            <span>{name}</span>
          </li>
        ))}
      </ul>
      <p className="note">{team.credit}</p>
    </div>
  );
}
