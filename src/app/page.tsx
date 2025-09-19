"use client";

import {
  ApolloClient,
  InMemoryCache,
  HttpLink,
  split,
  gql,
} from "@apollo/client";
import { GraphQLWsLink } from "@apollo/client/link/subscriptions";
import { createClient } from "graphql-ws";
import { getMainDefinition } from "@apollo/client/utilities";
import { useEffect, useState } from "react";
import { toast, Toaster } from "sonner";
import { Plus, Pencil, Trash2, X, Loader2 } from "lucide-react"; // ✅ Added loader icon

type User = { id: string; name: string };

const httpLink = new HttpLink({ uri: "https://gqlcrud-backend.onrender.com/graphql" });

const wsLink =
  typeof window !== "undefined"
    ? new GraphQLWsLink(createClient({ url: "wss://gqlcrud-backend.onrender.com/graphql" }))
    : null;

const splitLink = wsLink
  ? split(
      ({ query }) => {
        const def = getMainDefinition(query);
        return (
          def.kind === "OperationDefinition" && def.operation === "subscription"
        );
      },
      wsLink,
      httpLink
    )
  : httpLink;

const client = new ApolloClient({ link: splitLink, cache: new InMemoryCache() });


const ALL_USERS = gql`query { user { id name } }`;
const USER_ADDED = gql`subscription { userAdded { id name } }`;
const USER_EDITED = gql`subscription { userEdited { id name } }`;
const USER_DELETED = gql`subscription { userDeleted { id name } }`;
const ADD_USER = gql`mutation($name: String!) { addUser(name: $name){id name}}`;
const EDIT_USER = gql`mutation($id:ID!,$name:String!){editUser(id:$id,name:$name){id name}}`;
const DELETE_USER = gql`mutation($id:ID!){deleteUser(id:$id){id name}}`;

export default function Page() {
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);

  const [newName, setNewName] = useState("");
  const [adding, setAdding] = useState(false);

  const [isEditOpen, setIsEditOpen] = useState(false);
  const [editUser, setEditUser] = useState<User | null>(null);
  const [editName, setEditName] = useState("");
  const [editing, setEditing] = useState(false);

  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Fetch data
  useEffect(() => {
    async function fetchUsers() {
      try {
        const res: any = await client.query<{ user: User[] }>({
          query: ALL_USERS,
        });
        setUsers(res.data.user);
      } finally {
        setLoading(false);
      }
    }
    fetchUsers();
  }, []);

  // Subscriptions
  useEffect(() => {
    const addedSub = client
      .subscribe<{ userAdded: User }>({ query: USER_ADDED })
      .subscribe({
        next: ({ data }) => {
          if (data?.userAdded) {
            setUsers((prev) =>
              prev.some((u) => u.id === data.userAdded.id)
                ? prev
                : [...prev, data.userAdded]
            );
            toast.success(`👤 ${data.userAdded.name} joined`);
          }
        },
      });

    const editedSub = client
      .subscribe<{ userEdited: User }>({ query: USER_EDITED })
      .subscribe({
        next: ({ data }) => {
          if (data?.userEdited) {
            setUsers((prev) =>
              prev.map((u) => (u.id === data.userEdited.id ? data.userEdited : u))
            );
            toast.info(`✏️ Updated: ${data.userEdited.name}`);
          }
        },
      });

    const deletedSub = client
      .subscribe<{ userDeleted: User }>({ query: USER_DELETED })
      .subscribe({
        next: ({ data }) => {
          if (data?.userDeleted) {
            setUsers((prev) => prev.filter((u) => u.id !== data.userDeleted.id));
            toast.error(`🗑️ ${data.userDeleted.name} removed`);
          }
        },
      });

    return () => {
      addedSub.unsubscribe();
      editedSub.unsubscribe();
      deletedSub.unsubscribe();
    };
  }, []);

  async function handleAddUser(e: React.FormEvent) {
    e.preventDefault();
    if (!newName.trim()) return;
    setAdding(true);
    try {
      await client.mutate({
        mutation: ADD_USER,
        variables: { name: newName.trim() },
      });
      setNewName("");
    } catch {
      toast.error("⚠️ User already exists.");
    } finally {
      setAdding(false);
    }
  }

  async function handleSaveEdit() {
    if (!editUser || !editName.trim()) return;
    setEditing(true);
    try {
      await client.mutate({
        mutation: EDIT_USER,
        variables: { id: editUser.id, name: editName.trim() },
      });
      setIsEditOpen(false);
      setEditUser(null);
    } catch {
      toast.error("Update failed.");
    } finally {
      setEditing(false);
    }
  }

  async function handleDeleteUser(id: string) {
    if (!confirm("Delete this user?")) return;
    setDeletingId(id);
    try {
      await client.mutate({ mutation: DELETE_USER, variables: { id } });
    } finally {
      setDeletingId(null);
    }
  }

  function openEditModal(user: User) {
    setEditUser(user);
    setEditName(user.name);
    setIsEditOpen(true);
  }

  if (loading) return <p className="p-4 text-gray-600">Loading...</p>;

  return (
    <main className="p-4 sm:p-6 max-w-2xl mx-auto">
      <Toaster position="top-right" richColors />
      <h1 className="text-2xl font-bold mb-4 text-gray-800 flex items-center gap-2">
        👥 Users
      </h1>

   
      <form onSubmit={handleAddUser} className="flex gap-2 mb-6">
        <input
          type="text"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder="Enter user name"
          className="border border-gray-300 rounded-xl p-2 flex-1 focus:outline-none focus:ring-2 focus:ring-gray-400"
          disabled={adding}
        />
        <button
          type="submit"
          disabled={adding}
          className="flex items-center justify-center gap-1 bg-gray-800 text-white px-4 rounded-xl shadow hover:bg-gray-700 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {adding ? <Loader2 size={18} className="animate-spin" /> : <Plus size={18} />}
          {adding ? "Adding..." : "Add"}
        </button>
      </form>

      <div className="grid gap-3 sm:grid-cols-1">
        {users.map((u) => (
          <div
            key={u.id}
            className="flex justify-between items-center p-4 bg-white border border-gray-200 rounded-xl shadow-sm hover:shadow-md transition"
          >
            <span className="font-medium text-gray-800">{u.name}</span>
            <div className="flex gap-2">
              <button
                className="p-2 rounded-lg bg-gray-100 hover:bg-gray-200 disabled:opacity-50"
                onClick={() => openEditModal(u)}
                disabled={deletingId === u.id}
              >
                <Pencil size={16} />
              </button>
              <button
                className="p-2 rounded-lg bg-red-100 hover:bg-red-200 disabled:opacity-50 disabled:cursor-not-allowed"
                onClick={() => handleDeleteUser(u.id)}
                disabled={deletingId === u.id}
              >
                {deletingId === u.id ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : (
                  <Trash2 size={16} />
                )}
              </button>
            </div>
          </div>
        ))}
      </div>

  
      {isEditOpen && editUser && (
        <div className="fixed inset-0 flex items-center justify-center bg-black bg-opacity-40 backdrop-blur-sm">
          <div className="bg-white rounded-xl shadow-xl p-6 w-11/12 max-w-md">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-lg font-semibold text-gray-800">Edit User</h2>
              <button onClick={() => setIsEditOpen(false)}>
                <X size={20} />
              </button>
            </div>
            <input
              type="text"
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              className="border border-gray-300 rounded-xl p-2 w-full focus:ring-2 focus:ring-gray-400 mb-4"
              disabled={editing}
            />
            <button
              onClick={handleSaveEdit}
              disabled={editing}
              className="w-full py-2 bg-gray-800 text-white rounded-xl hover:bg-gray-700 disabled:opacity-50"
            >
              {editing ? <Loader2 size={18} className="animate-spin mx-auto" /> : "Save Changes"}
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
