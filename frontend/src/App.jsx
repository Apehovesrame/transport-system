import { useState, useEffect } from 'react'
import { BrowserRouter, Routes, Route, Link, useNavigate, Navigate } from 'react-router-dom'
import './App.css'

const API = 'http://localhost:8000/api.php'
const apiCall = async (action, method = 'GET', body = null) => {
  const opts = { method }
  if (body) opts.body = JSON.stringify(body)
  try {
    const res = await fetch(`${API}?action=${action}`, opts)
    return await res.json()
  } catch (e) {
    return { status: 'error', message: 'Ошибка сети' }
  }
}

const VALIDATORS = {
  fio: (val) => /^[а-яА-ЯёЁa-zA-Z]+(?:-[а-яА-ЯёЁa-zA-Z]+)?(?:\s+[а-яА-ЯёЁa-zA-Z]+(?:-[а-яА-ЯёЁa-zA-Z]+)?)*$/.test(val),
  passport: (val) => /^\d{10}$/.test(val)
}

// === КОМПОНЕНТ ДЛЯ ВВОДА ГОРОДА (С ПОДСКАЗКАМИ) ===
function CityInput({ value, onChange, placeholder, style }) {
  const [cities, setCities] = useState([])
  // Загружаем список городов один раз
   useEffect(() => { 
      // Проверяем, что ответ от API - это массив
      apiCall('get_all_stops_list').then(data => {
          if (Array.isArray(data)) {
              setCities(data)
          }
      }) 
  }, [])

  return (
    <>
      <input 
        list="city-options" 
        value={value} 
        onChange={onChange} 
        placeholder={placeholder} 
        style={style}
      />
      <datalist id="city-options">
        {Array.isArray(cities) && cities.map((c, i) => <option key={i} value={c} />)}
      </datalist>
    </>
  )
}

// --- КОМПОНЕНТ: СЕТКА МЕСТ ---
// Добавили параметр lastUpdate
function SeatSelector({ tripId, selectedSeat, onSelect, lastUpdate }) {
  const [capacity, setCapacity] = useState(0)
  const [occupied, setOccupied] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if(!tripId) return;
    // Убираем setLoading(true), чтобы не мигало при каждом обновлении
    apiCall(`get_trip_seats&trip_id=${tripId}`).then(res => {
      setCapacity(res.capacity)
      setOccupied(res.occupied.map(Number))
      setLoading(false)
    })
  }, [tripId, lastUpdate]) // <--- ВАЖНО: Добавили lastUpdate в зависимости

  if (loading) return <div>Загрузка мест...</div>

  const seats = Array.from({ length: capacity }, (_, i) => i + 1)

  return (
    <div className="seat-grid">
      {seats.map(num => {
        const isTaken = occupied.includes(num)
        const isSelected = selectedSeat == num 
        
        return (
          <button 
            key={num}
            disabled={isTaken}
            onClick={() => onSelect(num)}
            className={`seat-btn ${isTaken ? 'taken' : ''} ${isSelected ? 'selected' : ''}`}
            title={isTaken ? 'Место занято' : `Место ${num}`}
          >
            {num}
          </button>
        )
      })}
    </div>
  )
}

// --- КОМПОНЕНТ: ПРОСМОТР И РЕДАКТИРОВАНИЕ БИЛЕТОВ (ОБНОВЛЕННЫЙ) ---
function TicketViewer({ tripId, onClose }) {
  const [tickets, setTickets] = useState([])
  const [editId, setEditId] = useState(null)
  const [editForm, setEditForm] = useState({})

  useEffect(() => { load() }, [tripId])
  const load = () => apiCall(`get_trip_tickets&trip_id=${tripId}`).then(setTickets)

  const startEdit = (t) => {
    setEditId(t.passenger_id)
    setEditForm({
      passenger_id: t.passenger_id,
      last_name: t.last_name,
      first_name: t.first_name,
      middle_name: t.middle_name || '',
      passport: t.passport_number
    })
  }

  const saveEdit = async () => {
    if(!VALIDATORS.fio(editForm.last_name) || !VALIDATORS.fio(editForm.first_name)) return alert('Ошибка ФИО (недопустимые символы)');
    if(!VALIDATORS.passport(editForm.passport)) return alert('Ошибка паспорта (должно быть ровно 10 цифр)');

    const res = await apiCall('update_ticket_passenger', 'POST', editForm)
    if(res.status === 'success') {
      alert('Данные пассажира обновлены')
      setEditId(null)
      load()
    } else {
      alert(res.message)
    }
  }

  const refund = async (ticketId) => {
    if(confirm('Оформить возврат билета? Место освободится.')) {
      await apiCall('refund_ticket', 'POST', {ticket_id: ticketId})
      load()
    }
  }

  return (
    <div className="modal-overlay">
      <div className="modal-content">
        <div style={{display:'flex', justifyContent:'space-between', alignItems:'center'}}>
            <h3>📋 Список пассажиров (Рейс #{tripId})</h3>
            <button onClick={onClose} style={{background:'#666'}}>Закрыть</button>
        </div>
        
        <table style={{width:'100%', marginTop:15, borderCollapse:'collapse'}}>
          <thead>
            <tr style={{background:'#eee'}}>
              <th>Место</th>
              <th>ФИО</th>
              <th>Паспорт РФ</th>
              <th>Куда</th>
              <th>Цена</th>
              <th>Действия</th>
            </tr>
          </thead>
          <tbody>
            {tickets.map(t => {
              const isEditing = editId === t.passenger_id;
              return (
                <tr key={t.ticket_id} style={{borderBottom:'1px solid #ddd'}}>
                  <td style={{textAlign:'center', fontWeight:'bold'}}>{t.seat_number}</td>
                  
                  <td>
                    {isEditing ? (
                      <div style={{display:'flex', gap:5, flexDirection:'column'}}>
                        <input value={editForm.last_name} onChange={e=>setEditForm({...editForm, last_name:e.target.value})} placeholder="Иванов" style={{width:100}}/>
                        <input value={editForm.first_name} onChange={e=>setEditForm({...editForm, first_name:e.target.value})} placeholder="Иван" style={{width:100}}/>
                        <input value={editForm.middle_name} onChange={e=>setEditForm({...editForm, middle_name:e.target.value})} placeholder="Иванович" style={{width:100}}/>
                      </div>
                    ) : (
                      `${t.last_name} ${t.first_name} ${t.middle_name||''}`
                    )}
                  </td>

                  <td>
                    {isEditing ? (
                      <input 
                        value={editForm.passport} 
                        onChange={e=>{
                            if(/^\d*$/.test(e.target.value)) setEditForm({...editForm, passport:e.target.value})
                        }} 
                        maxLength={10} 
                        placeholder="10 цифр"
                        style={{width:100}}
                      />
                    ) : t.passport_number}
                  </td>

                  <td>{t.destination}</td>
                  <td>{t.cost} ₽</td>
                  
                  <td>
                    {isEditing ? (
                      <div style={{display:'flex', gap:5}}>
                        <button onClick={saveEdit} style={{background:'green', padding:'5px'}}>💾</button>
                        <button onClick={()=>setEditId(null)} style={{background:'gray', padding:'5px'}}>✖</button>
                      </div>
                    ) : (
                      <div style={{display:'flex', gap:5}}>
                        <button onClick={()=>startEdit(t)} style={{background:'#ffc107', color:'black', padding:'5px'}}>✎</button>
                        <button onClick={()=>refund(t.ticket_id)} style={{background:'red', padding:'5px'}}>🗑</button>
                      </div>
                    )}
                  </td>
                </tr>
              )
            })}
            {tickets.length === 0 && <tr><td colSpan="6" style={{textAlign:'center', padding:20}}>Билетов пока не продано</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  )
}

// --- 1. АВТОБУСЫ (ОБНОВЛЕННЫЙ) ---
function BusManager() {
  const [buses, setBuses] = useState([])
  const [models, setModels] = useState([]) // Список моделей для подсказок
  const [form, setForm] = useState({ bus_id: '', license: '', model: '', seats: 20, image: '' })
  const [isEditing, setIsEditing] = useState(false)

  // Загружаем автобусы и список моделей
  useEffect(() => { 
      load(); 
      loadModels();
  }, [])

  const load = () => apiCall('get_buses').then(setBuses)
  const loadModels = () => apiCall('get_bus_models').then(setModels)

  const handleFile = (e) => {
    const file = e.target.files[0]
    if (file) {
      const reader = new FileReader()
      reader.onloadend = () => setForm({ ...form, image: reader.result })
      reader.readAsDataURL(file)
    }
  }

  const edit = (bus) => {
    setForm({
        bus_id: bus.bus_id,
        license: bus.license_plate,
        model: bus.model,
        seats: bus.seat_capacity,
        // Если картинка есть, добавляем префикс base64 для отображения
        image: bus.image ? `data:image/jpeg;base64,${bus.image}` : ''
    })
    setIsEditing(true)
    window.scrollTo(0,0)
  }

  const cancelEdit = () => {
    setForm({ bus_id: '', license: '', model: '', seats: 20, image: '' })
    setIsEditing(false)
    // Очищаем input type=file (визуально)
    document.getElementById('bus-file-input').value = '';
  }

  const clearImage = () => {
    // Ставим специальный флаг REMOVE, чтобы бэкенд удалил фото
    setForm({ ...form, image: 'REMOVE' })
    document.getElementById('bus-file-input').value = '';
  }

  const save = async () => {
    if (!form.license || !form.model) { alert('Заполните Гос. номер и Модель!'); return; }
    
    const res = await apiCall('save_bus', 'POST', form)
    
    if(res.status === 'error') {
        alert(res.message); 
    } else { 
        alert(isEditing ? 'Автобус обновлен' : 'Автобус добавлен'); 
        load(); 
        loadModels(); // Обновляем список моделей, вдруг добавили новую
        cancelEdit(); 
    }
  }

  const del = async (id) => {
    if(confirm('Вы уверены, что хотите удалить этот автобус?')) { 
        const res = await apiCall('delete_bus', 'POST', {id}); 
        if (res.status === 'success') load();
        else alert(res.message);
    }
  }

  return (
    <div>
      <h3>🚌 Управление автопарком</h3>
      <div className="form-box" style={{borderColor: isEditing ? '#ff9800' : '#ddd', borderWidth: isEditing ? 2 : 1}}>
        <h4>{isEditing ? 'Редактирование автобуса' : 'Добавление автобуса'}</h4>
        
        <div style={{display:'flex', gap:20, alignItems:'flex-start'}}>
            {/* Левая часть: Поля */}
            <div style={{flex: 1}}>
                <div style={{marginBottom:10}}>
                    <label>Гос. номер:</label><br/>
                    <input placeholder="А777АА 33" value={form.license} onChange={e=>setForm({...form, license: e.target.value})} />
                </div>
                
                <div style={{marginBottom:10}}>
                    <label>Модель:</label><br/>
                    <input 
                        list="bus-models" 
                        placeholder="Выберите или введите..." 
                        value={form.model} 
                        onChange={e=>setForm({...form, model: e.target.value})} 
                    />
                    <datalist id="bus-models">
                        {models.map((m, i) => <option key={i} value={m} />)}
                    </datalist>
                </div>

                <div style={{marginBottom:10}}>
                    <label>Вместимость:</label><br/>
                    <input type="number" placeholder="20" value={form.seats} onChange={e=>setForm({...form, seats: e.target.value})} style={{width: 80}} />
                </div>
            </div>

            <div style={{flex: 1, borderLeft:'1px solid #eee', paddingLeft:20}}>
                <label>Фотография:</label><br/>
                
                <div style={{width:200, height:120, background:'#eee', display:'flex', alignItems:'center', justifyContent:'center', marginBottom:10, overflow:'hidden', borderRadius:4, border:'1px solid #ccc'}}>
                    {form.image && form.image !== 'REMOVE' ? (
                        <img src={form.image} alt="Preview" style={{width:'100%', height:'100%', objectFit:'cover'}} />
                    ) : (
                        <span style={{color:'#999', fontSize:'0.8em'}}>Нет фото</span>
                    )}
                </div>

                <input type="file" id="bus-file-input" onChange={handleFile} accept="image/*" style={{width:'100%', marginBottom:5}} />
                
                {(form.image && form.image !== 'REMOVE') && (
                    <button onClick={clearImage} style={{background:'#ff4444', padding:'5px 10px', fontSize:'0.8em'}}>Удалить фото</button>
                )}
            </div>
        </div>

        <div style={{marginTop: 15, display:'flex', gap:10}}>
            <button onClick={save} style={{background:'green', flex:1}}>{isEditing ? 'СОХРАНИТЬ ИЗМЕНЕНИЯ' : 'ДОБАВИТЬ В ПАРК'}</button>
            {isEditing && <button onClick={cancelEdit} style={{background:'#666'}}>Отмена</button>}
        </div>
      </div>

      <div className="grid">
        {buses.map(b => (
          <div key={b.bus_id} className="card" style={{position:'relative'}}>
            {b.image && <img src={`data:image/jpeg;base64,${b.image}`} alt="bus" style={{width:'100%', height:'150px', objectFit:'cover', borderRadius:4}} />}
            <div style={{marginTop:5}}>
                <b>{b.license_plate}</b>
                <div style={{color:'#666', fontSize:'0.9em'}}>{b.model}</div> 
                <div style={{fontSize:'0.8em', marginTop:2}}>💺 {b.seat_capacity} мест</div>
            </div>
            
            <div style={{marginTop:10, display:'flex', gap:5}}>
                <button onClick={() => edit(b)} style={{flex:1, background:'#ffc107', color:'black', padding:5}}>✎ Изменить</button>
                <button onClick={() => del(b.bus_id)} style={{background:'#dc3545', padding:5}}>🗑</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

// --- 2. ВОДИТЕЛИ (ОБНОВЛЕННЫЙ) ---
function DriverManager() {
  const [drivers, setDrivers] = useState([])
  const [form, setForm] = useState({ driver_id: '', last_name: '', first_name: '', middle_name: '' })
  const [errors, setErrors] = useState({})
  const [isEditing, setIsEditing] = useState(false)

  useEffect(() => { load() }, [])
  const load = () => apiCall('get_drivers').then(setDrivers)
  
  const validateWord = (val) => /^[а-яА-ЯёЁa-zA-Z]+(?:-[а-яА-ЯёЁa-zA-Z]+)*$/.test(val)

  const handleChange = (field, val) => {
    setForm({...form, [field]: val})
    
    if (val && !validateWord(val)) {
      setErrors({...errors, [field]: true})
    } else {
      const newErr = {...errors}; delete newErr[field]; setErrors(newErr)
    }
  }

  const edit = (d) => {
    setForm(d)
    setIsEditing(true)
    setErrors({})
    window.scrollTo(0,0)
  }

  const cancelEdit = () => {
    setForm({ driver_id: '', last_name: '', first_name: '', middle_name: '' })
    setIsEditing(false)
    setErrors({})
  }

  const save = async () => {
    // Проверка перед отправкой
    if (Object.keys(errors).length > 0) return alert('Исправьте ошибки (выделены красным)!');
    if (!form.last_name || !form.first_name) return alert('Фамилия и Имя обязательны!');

    const res = await apiCall('save_driver', 'POST', form);
    
    if (res.status === 'success') {
        load();
        cancelEdit();
    } else {
        alert(res.message);
    }
  }

  const del = async (id) => { 
      if(confirm('Удалить водителя?')) { 
          await apiCall('delete_driver','POST',{id}); 
          load(); 
      } 
  }

  return (
    <>
      <h3>👨‍✈️ Управление водителями</h3>
      <div className="form-box" style={{borderColor: isEditing ? '#ff9800' : '#ddd', borderWidth: isEditing ? 2 : 1}}>
        <h4>{isEditing ? 'Редактирование водителя' : 'Добавление водителя'}</h4>
        
        <div style={{display:'flex', gap:10, flexWrap:'wrap'}}>
            <div style={{flex:1}}>
                <label>Фамилия</label>
                <input 
                    placeholder="Иванов (или Иванов-Петров)" 
                    value={form.last_name} 
                    className={errors.last_name?'error-input':''} 
                    onChange={e=>handleChange('last_name', e.target.value)} 
                    style={{width:'100%'}}
                />
            </div>
            <div style={{flex:1}}>
                <label>Имя</label>
                <input 
                    placeholder="Иван" 
                    value={form.first_name} 
                    className={errors.first_name?'error-input':''} 
                    onChange={e=>handleChange('first_name', e.target.value)} 
                    style={{width:'100%'}}
                />
            </div>
            <div style={{flex:1}}>
                <label>Отчество</label>
                <input 
                    placeholder="Иванович" 
                    value={form.middle_name} 
                    className={errors.middle_name?'error-input':''} 
                    onChange={e=>handleChange('middle_name', e.target.value)} 
                    style={{width:'100%'}}
                />
            </div>
        </div>

        {Object.keys(errors).length > 0 && (
            <div className="err-msg" style={{marginTop:10}}>
                Ошибка: Используйте только буквы! Цифры и спецсимволы запрещены. Двойные тире запрещены.
            </div>
        )}

        <div style={{marginTop:15, display:'flex', gap:10}}>
            <button onClick={save} style={{background:'green', flex:1}}>{isEditing ? 'СОХРАНИТЬ' : 'ДОБАВИТЬ'}</button>
            {isEditing && <button onClick={cancelEdit} style={{background:'gray'}}>Отмена</button>}
        </div>
      </div>

      <ul style={{padding:0, listStyle:'none'}}>
        {drivers.map(d => (
          <li key={d.driver_id} className="card" style={{display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:5}}>
            <span>
                <b>{d.last_name}</b> {d.first_name} {d.middle_name}
            </span>
            <div>
                <button onClick={()=>edit(d)} style={{marginRight:5, background:'#ffc107', color:'black', padding:'2px 8px'}}>✎</button>
                <button onClick={()=>del(d.driver_id)} style={{background:'#dc3545', padding:'2px 8px'}}>🗑</button>
            </div>
          </li>
        ))}
      </ul>
    </>
  )
}

// --- 3. МАРШРУТЫ (С ПОЛНОЙ ЦЕНОЙ) ---
function RouteManager() {
  const [routes, setRoutes] = useState([])
  
  const [form, setForm] = useState({ number: '', dep: '', dest: '', durationH: '', durationM: '', totalPrice: '', stops: [] })
  const [tempStop, setTempStop] = useState({ name: '', h: '', m: '', price: '' })
  
  const [isEditing, setIsEditing] = useState(false)
  const [currentRouteId, setCurrentRouteId] = useState(null)

  useEffect(() => { load() }, [])
  const load = () => apiCall('get_routes').then(setRoutes)

  const edit = async (id) => {
    const data = await apiCall(`get_route_details&id=${id}`)
    
    const totalH = Math.floor(data.duration_minutes / 60)
    const totalM = data.duration_minutes % 60

    const intermediateStops = []
    let finalPrice = ''

    data.stops.forEach(s => {
        if (s.name === data.destination_point && s.arrival_time_from_start == data.duration_minutes) {
            finalPrice = s.price_from_start
        } else {
            intermediateStops.push({
                name: s.name,
                totalMinutes: s.arrival_time_from_start,
                price: s.price_from_start
            })
        }
    })

    setForm({
      number: data.route_number,
      dep: data.departure_point,
      dest: data.destination_point,
      durationH: totalH,
      durationM: totalM,
      totalPrice: finalPrice, // Загружаем полную цену
      stops: intermediateStops
    })
    setCurrentRouteId(data.route_id)
    setIsEditing(true)
    window.scrollTo(0, 0)
  }

  const cancelEdit = () => {
    setForm({ number: '', dep: '', dest: '', durationH: '', durationM: '', totalPrice: '', stops: [] })
    setTempStop({ name: '', h: '', m: '', price: '' })
    setIsEditing(false)
    setCurrentRouteId(null)
  }

  const addStopToRoute = () => {
    if (!tempStop.name) return alert('Введите название города');
    const h = parseInt(tempStop.h) || 0;
    const m = parseInt(tempStop.m) || 0;
    const price = parseFloat(tempStop.price) || 0;
    const totalMinutes = h * 60 + m;

    if (totalMinutes <= 0) return alert('Время в пути не может быть 0');
    if (price <= 0) return alert('Цена не может быть 0');

    if (form.stops.length > 0) {
      const prev = form.stops[form.stops.length - 1];
      if (totalMinutes <= prev.totalMinutes) {
        return alert(`Ошибка времени! Предыдущая остановка была через ${Math.floor(prev.totalMinutes/60)}ч ${prev.totalMinutes%60}м.`);
      }
      if (price <= prev.price) {
        return alert(`Ошибка цены! Предыдущая остановка стоила ${prev.price} руб.`);
      }
    }

    setForm({
      ...form, 
      stops: [...form.stops, { name: tempStop.name, totalMinutes, price }]
    })
    setTempStop({ name: '', h: '', m: '', price: '' })
  }

  const removeStop = (idx) => {
    setForm({...form, stops: form.stops.filter((_, i) => i !== idx)})
  }

  const save = async () => {
    const totalDuration = (parseInt(form.durationH) || 0) * 60 + (parseInt(form.durationM) || 0);
    const totalPrice = parseFloat(form.totalPrice);

    if (!form.number || !form.dep || !form.dest) return alert("Заполните основные поля (№, Откуда, Куда)");
    if (totalDuration <= 0) return alert('Укажите общее время пути');
    if (!totalPrice || totalPrice <= 0) return alert('Укажите цену за полный маршрут!');

    if (form.stops.length > 0) {
        const lastStop = form.stops[form.stops.length - 1];
        
        if (totalDuration <= lastStop.totalMinutes) {
            return alert(`Ошибка! Полное время (${form.durationH}ч ${form.durationM}м) должно быть больше времени последней остановки.`);
        }
        if (totalPrice <= lastStop.price) {
            return alert(`Ошибка! Полная цена (${totalPrice}р) должна быть выше цены до ${lastStop.name} (${lastStop.price}р).`);
        }
    }

    const apiPayload = {
      route_id: currentRouteId,
      number: form.number,
      dep: form.dep,
      dest: form.dest,
      duration: totalDuration,
      total_price: totalPrice, // Отправляем полную цену
      stops: form.stops.map(s => ({
        name: s.name,
        time: s.totalMinutes,
        price: s.price
      }))
    }

    const res = await apiCall('save_route', 'POST', apiPayload)
    if(res.status === 'success') { 
      alert('Маршрут успешно сохранен'); 
      load(); 
      cancelEdit(); 
    } else alert(res.message)
  }
  
  const del = async (id) => { if(confirm('Удалить маршрут?')) { await apiCall('delete_route','POST',{id}); load(); } }

  return (
    <div>
      <h3>🗺 Маршруты</h3>
      <div className="form-box" style={{borderColor: isEditing ? '#ff9800' : '#ddd', borderWidth: isEditing ? 2 : 1}}>
        <h4 style={{marginTop:0}}>{isEditing ? `Редактирование: ${form.number}` : 'Новый маршрут'}</h4>
        
        <div style={{display:'flex', gap:10, flexWrap:'wrap', alignItems:'flex-end'}}>
          <div>
            <label>№ Маршрута</label><br/>
            <input placeholder="101" value={form.number} onChange={e=>setForm({...form, number: e.target.value})} style={{width:80}}/>
          </div>
          <div>
            <label>Откуда</label><br/>
            <CityInput placeholder="Муром" value={form.dep} onChange={e=>setForm({...form, dep: e.target.value})} />
          </div>
          <div>
            <label>Куда</label><br/>
            <CityInput placeholder="Москва" value={form.dest} onChange={e=>setForm({...form, dest: e.target.value})} />
          </div>
        </div>

        <div style={{display:'flex', gap:20, marginTop:15, background:'#e3f2fd', padding:10, borderRadius:4}}>
            <div>
                <label><b>Полное время в пути:</b></label><br/>
                <div style={{display:'flex', alignItems:'center', gap:5}}>
                    <input type="number" placeholder="ЧЧ" value={form.durationH} onChange={e=>setForm({...form, durationH: e.target.value})} style={{width:70}} min="0"/> ч
                    <input type="number" placeholder="ММ" value={form.durationM} onChange={e=>setForm({...form, durationM: e.target.value})} style={{width:70}} min="0" max="59"/> м
                </div>
            </div>
            <div>
                <label><b>Цена за полный путь:</b></label><br/>
                <input type="number" placeholder="0" value={form.totalPrice} onChange={e=>setForm({...form, totalPrice: e.target.value})} style={{width:100, fontWeight:'bold'}} min="0"/> ₽
            </div>
        </div>
        
        <div style={{background:'#fff', padding:15, marginTop:15, border:'1px solid #ccc', borderRadius:4}}>
          <h5 style={{marginTop:0}}>Промежуточные остановки (Опционально)</h5>
          
          <div style={{display:'flex', gap:10, alignItems:'flex-end', background:'#f9f9f9', padding:10, borderRadius:4}}>
            <div style={{flex:2}}>
                <label style={{fontSize:'0.8em', color:'#666'}}>Город</label><br/>
                <CityInput placeholder="Например: Владимир" value={tempStop.name} onChange={e=>setTempStop({...tempStop, name: e.target.value})} style={{width:'100%'}} />
            </div>
            <div>
                <label style={{fontSize:'0.8em', color:'#666'}}>Время от старта</label><br/>
                <div style={{display:'flex', alignItems:'center', gap:5}}>
                    <input type="number" placeholder="ЧЧ" value={tempStop.h} onChange={e=>setTempStop({...tempStop, h: e.target.value})} style={{width:60}} min="0"/> :
                    <input type="number" placeholder="ММ" value={tempStop.m} onChange={e=>setTempStop({...tempStop, m: e.target.value})} style={{width:60}} min="0" max="59"/>
                </div>
            </div>
            <div style={{flex:1}}>
                <label style={{fontSize:'0.8em', color:'#666'}}>Цена (руб)</label><br/>
                <input type="number" placeholder="0" value={tempStop.price} onChange={e=>setTempStop({...tempStop, price: e.target.value})} style={{width:'100%'}} min="0"/>
            </div>
            <button onClick={addStopToRoute} style={{height:36, background:'#2196F3'}}>+ Добавить</button>
          </div>

          {form.stops.length > 0 ? (
            <table style={{width:'100%', marginTop:10, borderCollapse:'collapse'}}>
                <thead>
                    <tr style={{background:'#eee', fontSize:'0.9em'}}>
                        <th style={{padding:5, textAlign:'left'}}>№</th>
                        <th style={{padding:5, textAlign:'left'}}>Остановка</th>
                        <th style={{padding:5, textAlign:'left'}}>Время прибытия</th>
                        <th style={{padding:5, textAlign:'left'}}>Цена билета</th>
                        <th></th>
                    </tr>
                </thead>
                <tbody>
                {form.stops.map((s, i) => (
                    <tr key={i} style={{borderBottom:'1px solid #eee'}}>
                    <td style={{padding:5}}>{i + 1}</td>
                    <td style={{padding:5}}><b>{s.name}</b></td>
                    <td style={{padding:5}}>{Math.floor(s.totalMinutes / 60)}ч {s.totalMinutes % 60}м</td>
                    <td style={{padding:5}}>{s.price} ₽</td>
                    <td style={{textAlign:'right'}}>
                        <button onClick={()=>removeStop(i)} style={{background:'#ff4444', padding:'2px 8px', fontSize:'0.8em'}}>Удалить</button>
                    </td>
                    </tr>
                ))}
                </tbody>
            </table>
          ) : <div style={{padding:10, color:'#999', textAlign:'center'}}>Без промежуточных остановок</div>}
        </div>

        <div style={{marginTop:20, display:'flex', gap:10}}>
          <button onClick={save} style={{background:'green', flex:1, padding:10, fontSize:'1.1em'}}>
            {isEditing ? 'СОХРАНИТЬ МАРШРУТ' : 'СОЗДАТЬ МАРШРУТ'}
          </button>
          {isEditing && <button onClick={cancelEdit} style={{background:'#666'}}>Отмена</button>}
        </div>
      </div>
      
      <ul style={{listStyle:'none', padding:0}}>
        {routes.map(r => (
          <li key={r.route_id} className="card" style={{display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:10}}>
            <div>
                <span className="route-badge" style={{marginRight:10}}>{r.route_number}</span>
                <b>{r.departure_point} ➝ {r.destination_point}</b>
                
                <span style={{color:'#666', marginLeft:10, fontSize:'0.9em'}}>
                    ({Math.floor(r.duration_minutes/60)}ч {r.duration_minutes%60}м)
                </span>

                <span style={{color:'green', marginLeft:15, fontWeight:'bold'}}>
                    {r.total_price ? `${r.total_price} ₽` : 'Нет цены'}
                </span>
            </div>
            <div>
                <button onClick={()=>edit(r.route_id)} style={{background:'#ffc107', color:'black', marginRight:5, border:'none', padding:'5px 10px', cursor:'pointer'}}>✎</button>
                <button onClick={()=>del(r.route_id)} style={{background:'#ff4444', color:'white', border:'none', padding:'5px 10px', cursor:'pointer'}}>Удалить</button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}

// --- 4. РЕЙСЫ (С ФУНКЦИЕЙ ПОЛНОГО УДАЛЕНИЯ) ---
function TripManager({ user }) {
  const [trips, setTrips] = useState([])
  const [routes, setRoutes] = useState([])
  const [availBuses, setAvailBuses] = useState([])
  const [availDrivers, setAvailDrivers] = useState([])
  const [form, setForm] = useState({ route_id: '', bus_id: '', start: '', end: '', driver_ids: [] })
  const [isEditing, setIsEditing] = useState(false)
  const [viewTicketsId, setViewTicketsId] = useState(null)

  useEffect(() => { load(); apiCall('get_routes').then(setRoutes); }, [])
  const load = () => apiCall('get_all_trips_admin').then(setTrips)

  const checkAvailability = async (start, end, tripId = 0) => {
    if (!start || !end) return;
    
    const startDate = new Date(start);
    const endDate = new Date(end);
    if (endDate <= startDate) return;

    const res = await apiCall('get_available_resources', 'POST', { start, end, trip_id: tripId });
    setAvailBuses(res.buses);
    setAvailDrivers(res.drivers);
  }

  const edit = async (id) => {
    const t = await apiCall(`get_trip_details&id=${id}`)
    const fmt = (d) => d ? d.replace(' ', 'T').substring(0, 16) : '';
    
    setForm({
        trip_id: t.trip_id,
        route_id: t.route_id,
        bus_id: t.bus_id,
        start: fmt(t.departure_datetime),
        end: fmt(t.arrival_datetime),
        driver_ids: t.driver_ids
    })
    
    await checkAvailability(fmt(t.departure_datetime), fmt(t.arrival_datetime), t.trip_id)
    setIsEditing(true)
    window.scrollTo(0,0)
  }

  const cancelEdit = () => {
    setForm({ route_id: '', bus_id: '', start: '', end: '', driver_ids: [] })
    setIsEditing(false)
    setAvailBuses([])
    setAvailDrivers([])
  }

  const handleDateChange = (f, v) => {
    const nf = { ...form, [f]: v };
    setForm(nf);
    if(nf.start && nf.end) checkAvailability(nf.start, nf.end, form.trip_id || 0);
  }

  const handleDriver = (id) => {
    const ids = form.driver_ids;
    setForm({...form, driver_ids: ids.includes(id) ? ids.filter(x=>x!==id) : [...ids, id]})
  }

  const save = async () => {
    if(!form.route_id || !form.start || !form.end) return alert('Заполните маршрут и даты!');
    
    const startDate = new Date(form.start);
    const endDate = new Date(form.end);
    const now = new Date();

    if (!isEditing && startDate < now) return alert('Ошибка! Нельзя создать рейс в прошлом.');
    if (endDate <= startDate) return alert('Ошибка! Время прибытия должно быть ПОЗЖЕ отправления.');
    if (!form.bus_id || form.driver_ids.length===0) return alert('Выберите автобус и водителей!');

    const res = await apiCall('save_trip', 'POST', {...form, user_id: user.user_id});
    if(res.status==='success') { alert('Сохранено'); load(); cancelEdit(); } else alert(res.message);
  }
  
  const toggleDel = async (id) => { await apiCall('delete_trip','POST',{id}); load(); }

  const hardDel = async (id) => {
    if (confirm('ВНИМАНИЕ! Вы собираетесь удалить рейс НАВСЕГДА.\nИстория продаж билетов на этот рейс также будет удалена.\nПродолжить?')) {
        const res = await apiCall('hard_delete_trip', 'POST', { id });
        if (res.status === 'success') {
            load();
        } else {
            alert('Ошибка удаления: ' + res.message);
        }
    }
  }

  return (
    <div>
      <h3>📅 Расписание рейсов</h3>
      <div className="form-box" style={{borderColor: isEditing?'orange':'#ddd'}}>
        <h4>{isEditing ? 'Редактирование рейса' : 'Создание рейса'}</h4>
        <div style={{display:'flex', gap:20, flexWrap:'wrap'}}>
          <div style={{flex:1, minWidth: 300}}>
            <label>Маршрут:</label>
            <select value={form.route_id} onChange={e=>setForm({...form, route_id:e.target.value})} style={{width:'100%'}}>
              <option value="">-- Выбор --</option>
              {routes.map(r=><option key={r.route_id} value={r.route_id}>{r.route_number} {r.destination_point}</option>)}
            </select>
            <div style={{marginTop:10}}>Отправление: <input type="datetime-local" value={form.start} onChange={e=>handleDateChange('start',e.target.value)} style={{width:'100%'}}/></div>
            <div style={{marginTop:10}}>Прибытие: <input type="datetime-local" value={form.end} onChange={e=>handleDateChange('end',e.target.value)} style={{width:'100%'}}/></div>
          </div>
          <div style={{flex:1, borderLeft:'1px solid #ccc', paddingLeft:10, minWidth: 300}}>
            <label>Свободные ресурсы:</label>
            {!form.start || !form.end ? <div><i>Выберите корректное время...</i></div> : (
              <>
                <select value={form.bus_id} onChange={e=>setForm({...form, bus_id:e.target.value})} style={{width:'100%', marginBottom:10}}>
                  <option value="">-- Автобус --</option>
                  {Array.isArray(availBuses) && availBuses.map(b=><option key={b.bus_id} value={b.bus_id}>{b.model} ({b.license_plate})</option>)}
                </select>
                <div style={{height:80, overflowY:'auto', border:'1px solid #ccc', padding:5, background:'#fff'}}>
                  {Array.isArray(availDrivers) && availDrivers.map(d=>(
                    <div key={d.driver_id}><label><input type="checkbox" checked={form.driver_ids.includes(d.driver_id)} onChange={()=>handleDriver(d.driver_id)}/> {d.last_name} {d.first_name}</label></div>
                  ))}
                  {(!availDrivers || availDrivers.length === 0) && <span style={{color:'red'}}>Нет водителей</span>}
                </div>
              </>
            )}
          </div>
        </div>
        <div style={{marginTop:10}}>
          <button onClick={save} style={{background:'green'}}>{isEditing?'ОБНОВИТЬ':'СОЗДАТЬ'}</button>
          {isEditing && <button onClick={cancelEdit} style={{marginLeft:10}}>Отмена</button>}
        </div>
      </div>
      {viewTicketsId && <TicketViewer tripId={viewTicketsId} onClose={()=>setViewTicketsId(null)} />}

      <table>
        <thead><tr><th>Дата</th><th>Маршрут</th><th>Автобус</th><th>Водители</th><th>Действия</th></tr></thead>
        <tbody>
          {trips.map(t => (
            <tr key={t.trip_id} style={{opacity:t.is_deleted?0.7:1, background:t.is_deleted?'#ffe6e6':'#fff'}}>
              <td>{t.departure_datetime}</td>
              <td>{t.route_number} в {t.destination_point}</td>
              <td>{t.model}</td>
              <td>{t.driver_names}</td>
              <td>
                 <button onClick={()=>setViewTicketsId(t.trip_id)} style={{background:'#2196F3', marginRight:5, border:'none', padding:'2px 5px'}} title="Пассажиры">
                    👥
                 </button>

                 <button onClick={()=>edit(t.trip_id)} disabled={t.is_deleted} style={{marginRight:5, background:'#ffc107', color:'black', padding:'2px 5px', border:'none'}}>✎</button>
                 <button onClick={()=>toggleDel(t.trip_id)} style={{background:t.is_deleted?'green':'#ff9800', padding:'2px 5px', color:'white', border:'none', marginRight: 5}}>
                    {t.is_deleted?'Восст.':'Архив'}
                 </button>
                 {t.is_deleted && <button onClick={()=>hardDel(t.trip_id)} style={{background:'black', color:'white', padding:'2px 7px', border:'none'}}>✖</button>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
// --- 5. УПРАВЛЕНИЕ СОТРУДНИКАМИ (С ПОДСВЕТКОЙ ОШИБОК) ---
function UserManager() {
  const [users, setUsers] = useState([])
  const [roles, setRoles] = useState([])
  const [form, setForm] = useState({ user_id: '', login: '', password: '', last_name: '', first_name: '', middle_name: '', role_id: '' })
  const [errors, setErrors] = useState({}) // Состояние для хранения ошибок
  const [isEditing, setIsEditing] = useState(false)

  useEffect(() => { 
      load(); 
      apiCall('get_roles').then(setRoles);
  }, [])

  const load = () => apiCall('get_users').then(setUsers)

  // Универсальный обработчик ввода (сбрасывает ошибку при вводе)
  const handleChange = (field, value) => {
    setForm(prev => ({ ...prev, [field]: value }))
    // Если поле было красным, убираем красноту
    if (errors[field]) {
        setErrors(prev => {
            const newErr = { ...prev }
            delete newErr[field]
            return newErr
        })
    }
  }

  const edit = (u) => {
    setForm({
        user_id: u.user_id,
        login: u.login,
        password: '',
        last_name: u.last_name,
        first_name: u.first_name,
        middle_name: u.middle_name || '',
        role_id: u.role_id
    })
    setIsEditing(true)
    setErrors({}) // Очищаем ошибки при открытии
    window.scrollTo(0,0)
  }

  const cancelEdit = () => {
    setForm({ user_id: '', login: '', password: '', last_name: '', first_name: '', middle_name: '', role_id: '' })
    setIsEditing(false)
    setErrors({})
  }

  const save = async () => {
    // 1. ВАЛИДАЦИЯ ПЕРЕД ОТПРАВКОЙ
    const newErrors = {}
    if (!form.login) newErrors.login = true
    if (!form.last_name) newErrors.last_name = true
    if (!form.first_name) newErrors.first_name = true
    if (!form.role_id) newErrors.role_id = true
    
    // Пароль обязателен только при создании нового
    if (!isEditing && !form.password) newErrors.password = true

    // Если есть ошибки - показываем их и не отправляем запрос
    if (Object.keys(newErrors).length > 0) {
        setErrors(newErrors)
        return // Прерываем функцию, alert не нужен, всё и так красное
    }

    const res = await apiCall('save_user', 'POST', form)
    if (res.status === 'success') {
        alert(isEditing ? 'Сотрудник обновлен' : 'Сотрудник создан');
        load();
        cancelEdit();
    } else {
        alert(res.message);
    }
  }

  const del = async (login) => {
    if (confirm(`Удалить сотрудника ${login}?`)) {
        const res = await apiCall('delete_user', 'POST', { login });
        if (res.status === 'success') load();
        else alert(res.message);
    }
  }

  return (
    <>
      <h3>👥 Сотрудники</h3>
      <div className="form-box" style={{borderColor: isEditing ? '#ff9800' : '#ddd', borderWidth: isEditing ? 2 : 1}}>
        <h4>{isEditing ? `Редактирование: ${form.login}` : 'Новый сотрудник'}</h4>
        
        <div style={{display:'flex', gap:10, marginBottom:10, flexWrap:'wrap'}}>
            <div style={{flex:1}}>
                <label>Логин:</label>
                <input 
                    placeholder="Придумайте логин" 
                    value={form.login} 
                    onChange={e=>handleChange('login', e.target.value)} 
                    disabled={isEditing} 
                    style={{width:'100%', background: isEditing ? '#eee' : 'white'}}
                    className={errors.login ? 'error-input' : ''}
                />
            </div>
            
            <div style={{flex:1}}>
                <label>Пароль:</label>
                <input 
                    type="password" 
                    placeholder={isEditing ? "Пусто = не менять" : "Придумайте пароль"} 
                    value={form.password} 
                    onChange={e=>handleChange('password', e.target.value)} 
                    style={{width: '100%'}} 
                    className={errors.password ? 'error-input' : ''}
                />
            </div>
            
            <div style={{flex:1}}>
                <label>Роль:</label>
                <select 
                    value={form.role_id} 
                    onChange={e=>handleChange('role_id', e.target.value)}
                    style={{width: '100%'}}
                    className={errors.role_id ? 'error-input' : ''}
                >
                    <option value="">-- Выберите роль --</option>
                    {roles.map(r => <option key={r.role_id} value={r.role_id}>{r.role_name}</option>)}
                </select>
            </div>
        </div>

        <div style={{display:'flex', gap:10}}>
            <input 
                placeholder="Фамилия" 
                value={form.last_name} 
                onChange={e=>handleChange('last_name', e.target.value)} 
                className={errors.last_name ? 'error-input' : ''}
            />
            <input 
                placeholder="Имя" 
                value={form.first_name} 
                onChange={e=>handleChange('first_name', e.target.value)} 
                className={errors.first_name ? 'error-input' : ''}
            />
            <input 
                placeholder="Отчество" 
                value={form.middle_name} 
                onChange={e=>handleChange('middle_name', e.target.value)} 
            />
        </div>
        
        {Object.keys(errors).length > 0 && (
            <div style={{color:'red', marginTop:10, fontSize:'0.9em'}}>
                Пожалуйста, заполните выделенные поля!
            </div>
        )}

        <div style={{marginTop:15, display:'flex', gap:10}}>
            <button onClick={save} style={{background:'green', flex:1}}>{isEditing ? 'СОХРАНИТЬ' : 'СОЗДАТЬ'}</button>
            {isEditing && <button onClick={cancelEdit} style={{background:'gray'}}>Отмена</button>}
        </div>
      </div>

      <table style={{width:'100%', borderCollapse:'collapse'}}>
        <thead>
            <tr style={{background:'#eee', textAlign:'left'}}>
                <th style={{padding:8}}>Логин</th>
                <th style={{padding:8}}>ФИО</th>
                <th style={{padding:8}}>Роль</th>
                <th style={{padding:8}}>Действия</th>
            </tr>
        </thead>
        <tbody>
            {users.map(u => (
                <tr key={u.user_id} style={{borderBottom:'1px solid #ddd'}}>
                    <td style={{padding:8}}><b>{u.login}</b></td>
                    <td style={{padding:8}}>{u.last_name} {u.first_name} {u.middle_name}</td>
                    <td style={{padding:8}}>
                        <span style={{
                            background: u.role_name==='Администратор'?'#ffeb3b' : u.role_name==='Кассир'?'#c8e6c9':'#e1f5fe',
                            padding:'2px 6px', borderRadius:4, fontSize:'0.9em'
                        }}>
                            {u.role_name}
                        </span>
                    </td>
                    <td style={{padding:8}}>
                        <button onClick={()=>edit(u)} style={{background:'#ffc107', color:'black', border:'none', marginRight:5, padding:'4px 8px', cursor:'pointer'}}>✎</button>
                        {u.login !== 'admin' && (
                            <button onClick={()=>del(u.login)} style={{background:'#f44336', color:'white', border:'none', padding:'4px 8px', cursor:'pointer'}}>🗑</button>
                        )}
                    </td>
                </tr>
            ))}
        </tbody>
      </table>
    </>
  )
}

// ================= ПАНЕЛЬ АДМИНИСТРАТОРА / ДИСПЕТЧЕРА =================

function AdminDashboard({ user }) {
  const [tab, setTab] = useState('sales');
  const isAdmin = user.role_name === 'Администратор';

  return (
    <div className="container">
      <h1>Панель управления ({user.role_name})</h1>
      <div className="tabs">
        <button onClick={()=>setTab('sales')} className={tab==='sales'?'active':''} style={{fontWeight:'bold', color:'blue'}}>💰 Продажа билетов</button>
        <button onClick={()=>setTab('trips')} className={tab==='trips'?'active':''}>Рейсы</button>
        <button onClick={()=>setTab('routes')} className={tab==='routes'?'active':''}>Маршруты</button>
        <button onClick={()=>setTab('buses')} className={tab==='buses'?'active':''}>Автобусы</button>
        <button onClick={()=>setTab('drivers')} className={tab==='drivers'?'active':''}>Водители</button>
        
        {isAdmin && (
            <button onClick={()=>setTab('users')} className={tab==='users'?'active':''} style={{color:'purple', fontWeight:'bold'}}>👥 Сотрудники</button>
        )}
      </div>
      <div className="tab-content">
      {tab==='sales' && <CashierPanel user={user}/>}
      {tab==='buses' && <BusManager/>}
      {tab==='drivers' && <DriverManager/>}
      {tab==='routes' && <RouteManager/>}
      {tab==='trips' && <TripManager user={user}/>}
      
      {tab==='users' && isAdmin && <UserManager/>}
    </div>
    </div>
  )
}

// --- ОБНОВЛЕННАЯ КАССА ---
function CashierPanel({ user }) {
  const [trips, setTrips] = useState([])
  const [selectedTrip, setSelectedTrip] = useState(null)
  const [stops, setStops] = useState([])
  const [form, setForm] = useState({ stop_id: '', price: 0, seat: null, fio: '', passport: '' })
  const [errors, setErrors] = useState({})
  const [viewTicketsId, setViewTicketsId] = useState(null) 
  const [updateTrigger, setUpdateTrigger] = useState(0)

  useEffect(() => { apiCall('get_trips').then(setTrips) }, [])

  const selectTrip = async (trip) => {
    setSelectedTrip(trip)
    const stopsData = await apiCall(`get_trip_stops&trip_id=${trip.trip_id}`)
    setStops(stopsData)
    setForm({ 
        stop_id: stopsData[0]?.stop_id || '', 
        price: stopsData[0]?.price_from_start || 0, 
        seat: null, 
        fio: '', 
        passport: '' 
    })
    setErrors({})
    setUpdateTrigger(Date.now())
  }

  const validateInput = (field, val) => {
    let isErr = false;

    if (field === 'passport') {
        if (!/^\d*$/.test(val)) return; 
        if (val.length === 10 && !VALIDATORS.passport(val)) isErr = true; 
    } else {
        if (field === 'fio' && !VALIDATORS.fio(val)) isErr = true;
    }

    if (isErr) setErrors(prev => ({...prev, [field]: true}))
    else { const newErr = {...errors}; delete newErr[field]; setErrors(newErr); }
    
    setForm(prev => ({...prev, [field]: val}))
  }

  const sell = async () => {
    if (form.passport.length !== 10) return alert('Паспорт должен состоять ровно из 10 цифр!');
    if (Object.keys(errors).length > 0 || !form.fio || !form.passport) {
      alert("Исправьте ошибки (красные поля)!"); return;
    }
    if (!form.seat) {
        alert("Выберите место на схеме!"); return;
    }
    const res = await apiCall('sell_ticket', 'POST', {
      ...form, trip_id: selectedTrip.trip_id, user_id: user.user_id
    })
    
    if(res.status==='success') { 
        alert(`Билет продан! Место: ${form.seat}`); 
        apiCall('get_trips').then(setTrips); 
        setUpdateTrigger(Date.now());
        setForm({...form, fio:'', passport:'', seat: null}); 
    } else {
        alert(res.message)
    }
  }

  return (
    <>
      <h1>Касса</h1>
      {viewTicketsId && <TicketViewer tripId={viewTicketsId} onClose={()=>setViewTicketsId(null)} />}

      <div style={{display:'flex', gap:'20px'}}>
        <div style={{width:'35%', maxHeight:'600px', overflowY:'auto'}}>
          {trips.filter(t=>!t.is_deleted).map(t => (
            <div key={t.trip_id} className="card" onClick={()=>selectTrip(t)} style={{borderColor: selectedTrip?.trip_id===t.trip_id?'blue':'#ddd', cursor:'pointer'}}>
              <div style={{display:'flex', justifyContent:'space-between'}}>
                  
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <span className="route-badge">{t.route_number}</span>
                  </div>
                </div> 
                  <button onClick={(e)=>{e.stopPropagation(); setViewTicketsId(t.trip_id)}} style={{fontSize:'0.8em', padding:'2px 5px', background:'#2196F3', color:'white', border:'none'}}>Списки</button>
              </div>
              {t.destination_point} <br/>
              {t.departure_datetime} <br/>
              <span style={{fontSize:'0.9em'}}>Свободно мест: <b style={{color:t.free_seats>0?'green':'red'}}>{t.free_seats}</b></span>
            </div>
          ))}
        </div>

        <div style={{width:'65%'}}>
          {selectedTrip ? (
            <div className="form-box">
              <h3>Оформление: Рейс {selectedTrip.route_number}</h3>
              <div style={{display:'flex', gap:20}}>
                  <div style={{flex:1}}>
                      <label>Куда:</label>
                      <select onChange={e=> {
                        const s = stops.find(x=>x.stop_id == e.target.value);
                        if(s) setForm({...form, stop_id: s.stop_id, price: s.price_from_start})
                      }} value={form.stop_id} style={{width:'100%'}}>
                        {stops.map(s => <option key={s.stop_id} value={s.stop_id}>{s.name} ({s.price_from_start} руб)</option>)}
                      </select>
                      
                      <div style={{marginTop:15}}>
                        <label>Цена:</label> 
                        <span style={{fontSize:'1.5em', fontWeight:'bold', color:'green', marginLeft:10}}>{form.price} ₽</span>
                      </div>

                      <div style={{marginTop:15}}>
                        <label>Данные пассажира:</label>
                        <input 
                            placeholder="ФИО (Иванов Иван Иванович)" 
                            value={form.fio} 
                            className={errors.fio ? 'error-input' : ''} 
                            onChange={e=>validateInput('fio', e.target.value)} 
                            style={{width:'100%', marginBottom:5, marginTop:5}} 
                        />
                        <input 
                            placeholder="Паспорт (10 цифр)" 
                            value={form.passport} 
                            maxLength={10}
                            className={errors.passport ? 'error-input' : ''} 
                            onChange={e=>validateInput('passport', e.target.value)} 
                            style={{width:'100%'}} 
                        />
                      </div>
                  </div>

                  <div style={{flex:1, borderLeft:'1px solid #ddd', paddingLeft:20}}>
                      <label>Выберите место:</label>
                      <div style={{textAlign:'center', marginBottom:5, fontSize:'1.2em', fontWeight:'bold'}}>
                          {form.seat ? `Место № ${form.seat}` : 'Не выбрано'}
                      </div>
                      <div style={{maxHeight:300, overflowY:'auto'}}>
                          <SeatSelector 
                            tripId={selectedTrip.trip_id} 
                            selectedSeat={form.seat} 
                            onSelect={(num) => setForm({...form, seat: num})} 
                            lastUpdate={updateTrigger}
                          />
                      </div>
                  </div>
              </div>
              <button onClick={sell} style={{background:'gold', color:'black', width:'100%', marginTop:20, fontSize:'1.1em', padding:10}} disabled={!form.seat}>ПРОДАТЬ БИЛЕТ</button>
            </div>
          ) : <div style={{padding:20, background:'#eee'}}>Выберите рейс из списка слева</div>}
        </div>
      </div>
    </>
  )
}

// --- ПУБЛИЧНОЕ РАСПИСАНИЕ С ПОКУПКОЙ БИЛЕТОВ ---
function PublicSchedule() {
  const [trips, setTrips] = useState([])
  const [filters, setFilters] = useState({ from: '', to: '', date: '' })
  
  // Состояния для модального окна покупки
  const [selectedTrip, setSelectedTrip] = useState(null)
  const [stops, setStops] = useState([]) // Остановки для выбранного рейса
  const [form, setForm] = useState({ stop_id: '', price: 0, seat: null, fio: '', passport: '' })
  const [errors, setErrors] = useState({})
  const [updateTrigger, setUpdateTrigger] = useState(0) // Чтобы обновлять занятые места

  // Загрузка рейсов
  const search = () => {
    let q = `get_trips`;
    if(filters.from) q += `&from=${filters.from}`;
    if(filters.to) q += `&to=${filters.to}`;
    if(filters.date) q += `&date=${filters.date}`;
    apiCall(q).then(setTrips)
  }

  useEffect(() => { search() }, [])

  // Открытие окна покупки
  const openBooking = async (trip) => {
    setSelectedTrip(trip)
    const stopsData = await apiCall(`get_trip_stops&trip_id=${trip.trip_id}`)
    setStops(stopsData)
    
    // Сброс формы (по умолчанию выбираем первую остановку)
    setForm({ 
        stop_id: stopsData[0]?.stop_id || '', 
        price: stopsData[0]?.price_from_start || 0, 
        seat: null, 
        fio: '', 
        passport: '' 
    })
    setErrors({})
    setUpdateTrigger(Date.now()) 
  }

  const closeBooking = () => {
    setSelectedTrip(null)
  }

  // Валидация ввода (как у кассира)
  const validateInput = (field, val) => {
    let isErr = false;
    if (field === 'passport' && !VALIDATORS.passport(val)) isErr = true;
    if (field === 'fio' && !VALIDATORS.fio(val)) isErr = true;
    if (isErr) setErrors(prev => ({...prev, [field]: true}))
    else { const newErr = {...errors}; delete newErr[field]; setErrors(newErr); }
    setForm({...form, [field]: val})
  }

  // Покупка билета
  const buyTicket = async () => {
    if (form.passport.length !== 10) return alert('Паспорт должен состоять ровно из 10 цифр!');
    if (Object.keys(errors).length > 0 || !form.fio || !form.passport) {
      alert("Пожалуйста, заполните ФИО и Паспорт корректно!"); return;
    }
    if (!form.seat) {
        alert("Пожалуйста, выберите место на схеме!"); return;
    }

    const res = await apiCall('sell_ticket', 'POST', {
      ...form, trip_id: selectedTrip.trip_id
    })
    
    if(res.status==='success') { 
        alert(`Билет успешно куплен! \nРейс: ${selectedTrip.route_number}\nМесто: ${form.seat}\nПассажир: ${form.fio}`); 
        search(); 
        closeBooking();
    } else {
        alert("Ошибка при покупке: " + res.message)
    }
  }

  return (
    <div className="container">
      <h1>📅 Расписание и Билеты</h1>
      
      <div className="form-box" style={{display:'flex', gap:10, alignItems:'flex-end', background:'#e3f2fd'}}>
        <div>Откуда:<br/><CityInput value={filters.from} onChange={e=>setFilters({...filters, from:e.target.value})} /></div>
        <div>Куда:<br/><CityInput value={filters.to} onChange={e=>setFilters({...filters, to:e.target.value})} /></div>
        <div>Дата:<br/><input type="date" value={filters.date} onChange={e=>setFilters({...filters, date:e.target.value})} /></div>
        <button onClick={search} style={{background:'#2196F3'}}>Найти рейсы</button>
      </div>

      <div className="grid">
        {trips.length > 0 ? trips.map(t => (
          <div key={t.trip_id} className="card" style={{borderLeft: '5px solid #2196F3'}}>
            <div style={{display:'flex', justifyContent:'space-between'}}>
                <h3>
                  <span className="route-badge">{t.route_number}</span>
                  <span>{t.destination_point}</span>
                </h3>
                <span style={{fontSize:'1.2em', fontWeight:'bold'}}>{t.departure_datetime.split(' ')[1].substring(0,5)}</span>
            </div>
            <p style={{color:'#666', margin:'5px 0'}}>{t.departure_datetime.split(' ')[0]}</p>
            <p>🚌 {t.model}</p>
            
            <div style={{display:'flex', justifyContent:'space-between', alignItems:'center', marginTop:15}}>
                <span style={{color:t.free_seats>0?'green':'red', fontWeight:'bold'}}>
                    {t.free_seats > 0 ? `${t.free_seats} мест` : 'МЕСТ НЕТ'}
                </span>
                
                {t.free_seats > 0 && (
                    <button onClick={()=>openBooking(t)} style={{background:'orange', color:'black', fontWeight:'bold'}}>
                        Купить билет
                    </button>
                )}
            </div>
          </div>
        )) : <p style={{padding:20, color:'#666'}}>Рейсов не найдено. Попробуйте изменить дату или город.</p>}
      </div>

      {selectedTrip && (
        <div className="modal-overlay">
          <div className="modal-content" style={{width:'900px'}}>
            <div style={{display:'flex', justifyContent:'space-between', marginBottom:20}}>
                <h2>Оформление билета: {selectedTrip.route_number}</h2>
                <button onClick={closeBooking} style={{background:'#666'}}>Закрыть</button>
            </div>

            <div style={{display:'flex', gap:30}}>
                <div style={{flex:1}}>
                    <label>Куда едем:</label>
                    <select 
                        style={{width:'100%', padding:8, marginBottom:15, fontSize:'1.1em'}}
                        onChange={e=> {
                            const s = stops.find(x=>x.stop_id == e.target.value);
                            if(s) setForm({...form, stop_id: s.stop_id, price: s.price_from_start})
                        }} 
                        value={form.stop_id}
                    >
                        {stops.map(s => <option key={s.stop_id} value={s.stop_id}>{s.name} ({s.price_from_start} руб)</option>)}
                    </select>

                    <div style={{fontSize:'1.5em', fontWeight:'bold', color:'green', marginBottom:20}}>
                        К оплате: {form.price} ₽
                    </div>

                    <label>Ваши данные:</label>
                    <input 
                        placeholder="ФИО (как в паспорте)" 
                        value={form.fio} 
                        className={errors.fio ? 'error-input' : ''} 
                        onChange={e=>validateInput('fio', e.target.value)} 
                        style={{width:'95%', marginBottom:10, padding:10}} 
                    />
                    
                    <input 
                        placeholder="Паспорт РФ (10 цифр)" 
                        value={form.passport} 
                        maxLength={10} 
                        className={errors.passport ? 'error-input' : ''} 
                        onChange={e=>validateInput('passport', e.target.value)} 
                        style={{width:'95%', padding:10}} 
                    />
                    {errors.passport && <div className="err-msg">Только цифры, ровно 10 знаков</div>}
                </div>

                <div style={{flex:1, borderLeft:'1px solid #eee', paddingLeft:20}}>
                    <h4 style={{marginTop:0}}>Выберите место: {form.seat ? <span style={{color:'blue'}}>№{form.seat}</span> : '...'}</h4>
                    <div style={{maxHeight:300, overflowY:'auto'}}>
                        <SeatSelector 
                            tripId={selectedTrip.trip_id} 
                            selectedSeat={form.seat} 
                            onSelect={(num) => setForm({...form, seat: num})} 
                            lastUpdate={updateTrigger}
                        />
                    </div>
                </div>
            </div>

            <button 
                onClick={buyTicket} 
                style={{width:'100%', marginTop:20, padding:15, fontSize:'1.2em', background: !form.seat ? '#ccc' : 'orange', color: 'black'}}
                disabled={!form.seat}
            >
                {form.seat ? `ОПЛАТИТЬ ${form.price} ₽` : 'ВЫБЕРИТЕ МЕСТО'}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

// === СТРАНИЦА: ВХОДв ===
function LoginPage({ onLogin }) {
  const [loginData, setLoginData] = useState('')
  const [passData, setPassData] = useState('')
  const navigate = useNavigate()

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!loginData || !passData) return alert('Введите логин и пароль')

    const res = await apiCall('login', 'POST', { login: loginData, password: passData })
    
    if (res.status === 'success') {
      onLogin(res.user) 
      navigate('/dashboard')
    } else {
      alert(res.message)
    }
  }

  return (
    <div className="login-container">
      <div className="login-card">
        <h2 style={{textAlign:'center', marginTop:0, color:'#333'}}>Авторизация</h2>
        <p style={{textAlign:'center', color:'#666', marginBottom:20}}>Вход для сотрудников</p>
        
        <form onSubmit={handleSubmit}>
          <div style={{marginBottom: 15}}>
            <label style={{display:'block', marginBottom:5, fontWeight:'bold'}}>Логин</label>
            <input 
              type="text" 
              placeholder="admin"
              value={loginData} 
              onChange={e => setLoginData(e.target.value)} 
              style={{width: '100%', padding: '10px', fontSize: '16px', boxSizing: 'border-box'}}
            />
          </div>

          <div style={{marginBottom: 25}}>
            <label style={{display:'block', marginBottom:5, fontWeight:'bold'}}>Пароль</label>
            <input 
              type="password" 
              placeholder="••••••"
              value={passData} 
              onChange={e => setPassData(e.target.value)} 
              style={{width: '100%', padding: '10px', fontSize: '16px', boxSizing: 'border-box'}}
            />
          </div>

          <button 
            type="submit" 
            style={{
              width: '100%', 
              padding: '12px', 
              fontSize: '16px', 
              background: '#2196F3', 
              color: 'white', 
              border: 'none', 
              borderRadius: '4px', 
              cursor: 'pointer',
              fontWeight: 'bold'
            }}
          >
            ВОЙТИ В СИСТЕМУ
          </button>
        </form>
        
        <div style={{textAlign:'center', marginTop:20}}>
            <Link to="/" style={{color:'#666', fontSize:'0.9em', textDecoration:'none'}}>← Вернуться к расписанию</Link>
        </div>
      </div>
    </div>
  )
}

function App() {
  const [user, setUser] = useState(() => JSON.parse(localStorage.getItem('user')))
  const login = (u) => { setUser(u); localStorage.setItem('user', JSON.stringify(u)) }
  const logout = () => { setUser(null); localStorage.removeItem('user') }

  return (
    <BrowserRouter>
      <nav style={{background:'#1f2937', padding:'0 2rem', color:'white', display:'flex', justifyContent:'space-between', alignItems:'center'}}>
        <b>Автовокзал</b>
        <div style={{display: 'flex', alignItems: 'center', gap: '10px'}}> 
          <Link to="/" className="nav-link">Расписание</Link>
          {user ? (
            <>
              <span style={{color: '#d1d5db'}}>{user.last_name} ({user.role_name})</span>
              <Link to="/dashboard" className="nav-link">Панель</Link>
              <button onClick={logout} className="nav-button-logout">Выход</button>
            </>
          ) : <Link to="/login" className="nav-link">Вход</Link>}
        </div>
      </nav>
      
      <Routes>
        <Route path="/" element={<PublicSchedule />} />
        <Route path="/login" element={<LoginPage onLogin={login} />} />
        <Route path="/dashboard" element={user ? (user.role_name === 'Кассир' ? <CashierPanel user={user}/> : <AdminDashboard user={user}/>) : <Navigate to="/login"/>} />
      </Routes>
    </BrowserRouter>
  )
}

export default App