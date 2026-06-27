import { useEffect, useState } from 'react'
import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

function getDefaultUsername() {
  return `Guest${Math.floor(Math.random() * 1000)}`
}

function App() {
  const [supabase, setSupabase] = useState(null)
  const [username, setUsername] = useState('')
  const [message, setMessage] = useState('')
  const [messages, setMessages] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [refreshing, setRefreshing] = useState(false)
  const [typingUsers, setTypingUsers] = useState({})
  const [typingTimeout, setTypingTimeout] = useState(null)
  const [toast, setToast] = useState(null)

  const refreshMessages = async (client) => {
    if (!client) return
    setRefreshing(true)
    try {
      const { data, error } = await client
        .from('messages')
        .select('*')
        .order('created_at', { ascending: true })

      if (error) {
        throw error
      }

      setMessages(data || [])
    } catch (err) {
      setError(err?.message || 'Failed to load messages')
    } finally {
      setRefreshing(false)
    }
  }

  const deleteMessage = async (messageId) => {
    if (!supabase) return
    try {
      const { error } = await supabase
        .from('messages')
        .delete()
        .eq('id', messageId)

      if (error) {
        throw error
      }

      setMessages((current) => current.filter((msg) => msg.id !== messageId))
    } catch (err) {
      setError(err?.message || 'Failed to delete message')
    }
  }

  const broadcastTyping = (client, isTyping) => {
    if (!client) return
    const channel = client.channel('typing-status')
    channel.send({
      type: 'broadcast',
      event: 'typing',
      payload: { username, isTyping }
    })
  }

  const handleMessageInput = (e) => {
    setMessage(e.target.value)

    if (typingTimeout) {
      clearTimeout(typingTimeout)
    }

    broadcastTyping(supabase, true)

    const timeout = setTimeout(() => {
      broadcastTyping(supabase, false)
    }, 1000)

    setTypingTimeout(timeout)
  }

  const showNotification = (senderName, content) => {
    setToast({ senderName, content })
    setTimeout(() => setToast(null), 4000)

    if (!('Notification' in window)) return

    const notify = () => {
      const title = `New message from ${senderName}`
      const originalTitle = document.title
      document.title = `New message • ${originalTitle}`

      const notification = new Notification(title, {
        body: content,
        requireInteraction: false
      })

      setTimeout(() => {
        document.title = originalTitle
      }, 4000)

      notification.onclick = () => {
        window.focus()
        document.title = originalTitle
      }
    }

    if (Notification.permission === 'granted') {
      notify()
    } else if (Notification.permission !== 'denied') {
      Notification.requestPermission().then((permission) => {
        if (permission === 'granted') {
          notify()
        }
      })
    }
  }

  useEffect(() => {
    const storedName = localStorage.getItem('chat-username')
    const name = storedName || getDefaultUsername()
    localStorage.setItem('chat-username', name)
    setUsername(name)

    if ('Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission().catch(() => {})
    }
  }, [])

  useEffect(() => {
    if (!supabaseUrl || !supabaseAnonKey) {
      setError('Supabase URL and anon key must be set in .env')
      setLoading(false)
      return
    }

    const client = createClient(supabaseUrl, supabaseAnonKey)
    setSupabase(client)
    setLoading(false)

    refreshMessages(client)

    const channel = client
      .channel('realtime-messages')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages' },
        (payload) => {
          console.log('New message received:', payload.new)
          setMessages((current) => {
            if (current.some((item) => item.id === payload.new.id)) {
              return current
            }
            return [...current, payload.new]
          })

          const senderName = payload.new.username
          const content = payload.new.content
          const currentName = localStorage.getItem('chat-username') || username
          const isFromMe = senderName === currentName

          if (!isFromMe) {
            showNotification(senderName, content)
          }
        }
      )
      .on(
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'messages' },
        (payload) => {
          console.log('Message deleted:', payload.old.id)
          setMessages((current) => current.filter((msg) => msg.id !== payload.old.id))
        }
      )
      .subscribe((status) => {
        console.log('Realtime subscription status:', status)
      })

    const typingChannel = client.channel('typing-status')
    typingChannel
      .on('broadcast', { event: 'typing' }, (payload) => {
        console.log('Typing broadcast:', payload)
        setTypingUsers((current) => {
          const updated = { ...current }
          if (payload.payload.isTyping) {
            updated[payload.payload.username] = true
            setTimeout(() => {
              setTypingUsers((prev) => {
                const next = { ...prev }
                delete next[payload.payload.username]
                return next
              })
            }, 3000)
          } else {
            delete updated[payload.payload.username]
          }
          return updated
        })
      })
      .subscribe()

    return () => {
      client.removeChannel(channel)
      client.removeChannel(typingChannel)
    }
  }, [])

  const handleNameSave = (event) => {
    event.preventDefault()
    const nextName = (username || '').trim() || getDefaultUsername()
    localStorage.setItem('chat-username', nextName)
    setUsername(nextName)
  }

  const handleRefresh = () => {
    refreshMessages(supabase)
  }

  const handleSend = async (event) => {
    event.preventDefault()
    if (!message.trim()) return
    if (!supabase) {
      setError('Supabase is not initialized yet.')
      return
    }

    const nextName = (username || '').trim() || getDefaultUsername()
    localStorage.setItem('chat-username', nextName)
    setUsername(nextName)

    try {
      const { data, error } = await supabase
        .from('messages')
        .insert([{ username: nextName, content: message.trim() }])
        .select()
        .single()

      if (error) {
        throw error
      }

      setMessages((current) => {
        if (current.some((item) => item.id === data.id)) {
          return current
        }
        return [...current, data]
      })
      setMessage('')
      broadcastTyping(supabase, false)
    } catch (err) {
      setError(err?.message || 'Failed to send message')
    }
  }

  return (
    <div className="app-shell">
      <div className="chat-card">
        <header>
          <div className="header-top">
            <h1>Supabase Realtime Chat</h1>
            <button className="refresh-btn" onClick={handleRefresh} disabled={refreshing} title="Refresh messages">
              ↻
            </button>
          </div>
          <p>Username: <strong>{username}</strong></p>
        </header>

        {toast && (
          <div className="toast">
            <strong>{toast.senderName}</strong>: {toast.content}
          </div>
        )}

        <form className="identity-form" onSubmit={handleNameSave}>
          <input
            type="text"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            placeholder="Enter your name"
          />
          <button type="submit">Save name</button>
        </form>
        <p className="helper-text">Use a different name on each device to chat with each other.</p>

        {error && <div className="error-box">{error}</div>}

        <div className="message-list">
          {messages.length === 0 ? (
            <div className="status">No messages yet. Say hello!</div>
          ) : (
            messages.map((msg) => (
              <div key={msg.id} className="message-item">
                <div className="message-meta">
                  <span className="message-name">{msg.username}</span>
                  <span className="message-time">
                    {new Date(msg.created_at).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit'
                    })}
                  </span>
                  {msg.username === username && (
                    <button 
                      className="delete-btn" 
                      onClick={() => deleteMessage(msg.id)}
                      title="Delete message"
                    >
                      ✕
                    </button>
                  )}
                </div>
                <div className="message-content">{msg.content}</div>
              </div>
            ))
          )}
        </div>

        {Object.keys(typingUsers).length > 0 && (
          <div className="typing-indicator">
            {Object.keys(typingUsers).join(', ')} {Object.keys(typingUsers).length === 1 ? 'is' : 'are'} typing...
          </div>
        )}

        <form className="message-form" onSubmit={handleSend}>
          <input
            type="text"
            value={message}
            onChange={handleMessageInput}
            placeholder="Type a message..."
            autoFocus
          />
          <button type="submit">Send</button>
        </form>
      </div>
    </div>
  )
}

export default App
